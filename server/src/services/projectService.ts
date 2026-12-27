import crypto from "crypto";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/ApiError";
import { generateFeasibilityAnalysis } from "./openaiService";
import type { Actor } from "./accessService";

type ProjectActor = Pick<Actor, "workspaceId" | "isAdmin">;

async function canAdminAccessUserProject(actor: ProjectActor | undefined, ownerUserId: string): Promise<boolean> {
  if (!actor?.isAdmin) return false;
  const member = await prisma.workspaceMember.findFirst({
    where: { workspaceId: actor.workspaceId, userId: ownerUserId },
    select: { id: true },
  });
  return Boolean(member);
}

// ——————————————————————————————————————————————
// Get All Projects for a User
// ——————————————————————————————————————————————
export async function getAllProjects(userId: string) {
  // للوصول إلى مشاريع أعضاء الفريق (التوافق مع المشاريع القديمة قبل ToolRun):
  // نجلب جميع المستخدمين المشاركين مع هذا المستخدم في أي مساحة عمل
  const userWorkspaces = await prisma.workspaceMember.findMany({
    where: { userId },
    select: { workspaceId: true, role: true }
  });

  const workspaceIds = userWorkspaces.map(w => w.workspaceId);
  
  // نجلب كل الأعضاء في هذه المساحات
  const teamMembers = await prisma.workspaceMember.findMany({
    where: { workspaceId: { in: workspaceIds } },
    select: { userId: true }
  });
  
  const teamUserIds = teamMembers.map(m => m.userId).filter((id): id is string => id !== null);
  teamUserIds.push(userId); // للتأكد

  const projects = await prisma.project.findMany({
    where: { userId: { in: Array.from(new Set(teamUserIds)) } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      industry: true,
      location: true,
      currency: true,
      targetCapital: true,
      isShared: true,
      createdAt: true,
      updatedAt: true,
      financialOutput: true,
    },
  });

  return projects.map((p) => {
    let status = 'غير محدد';
    if (p.financialOutput) {
      try {
        const parsed = typeof p.financialOutput === 'string' ? JSON.parse(p.financialOutput) : p.financialOutput;
        status = (parsed as any).status;
        
        // Backward compatibility for existing projects
        if (!status && parsed.monthlyNetProfit !== undefined) {
           const annualNetProfit = parsed.monthlyNetProfit * 12;
           const roi = p.targetCapital > 0 ? (annualNetProfit / p.targetCapital) * 100 : 0;
           if (parsed.monthlyNetProfit > 0) {
             status = roi > 20 ? 'ممتاز' : 'جيد';
           } else {
             status = 'مخاطرة عالية';
           }
        }
      } catch (e) {}
    }
    
    return {
      ...p,
      financialOutput: undefined, // remove to save payload size
      status: status || 'غير محدد',
    };
  });
}

// ——————————————————————————————————————————————
// Get Project by ID
// ——————————————————————————————————————————————
export async function getProjectById(projectId: string, userId: string, actor?: ProjectActor) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
  });

  if (!project) {
    throw ApiError.notFound("دراسة الجدوى المطلوبة غير موجودة.");
  }

  if (project.userId !== userId && !(await canAdminAccessUserProject(actor, project.userId))) {
    throw ApiError.accessDenied("ليس لديك صلاحية الوصول لهذه الدراسة.");
  }

  return parseProjectJSON(project);
}

// ——————————————————————————————————————————————
// Create Project
// ——————————————————————————————————————————————
export async function createProject(
  userId: string,
  data: {
    name: string;
    industry: string;
    location: string;
    currency?: string;
    targetCapital: number;
    durationYears?: number;
    description: string;
    financialInputs: Record<string, any>;
  }
) {
  // Check user generation limits (-1 = غير محدود)
  const userLimit = await prisma.userLimit.findUnique({
    where: { userId },
  });

  if (userLimit) {
    // Reset counter if past reset date
    if (new Date() > userLimit.resetAt) {
      await prisma.userLimit.update({
        where: { userId },
        data: {
          generationsUsed: 0,
          resetAt: getNextMonthDate(),
        },
      });
    } else if (
      userLimit.generationsLimit >= 0 &&
      userLimit.generationsUsed >= userLimit.generationsLimit
    ) {
      throw ApiError.insufficientLimits();
    }
  }

  // Generate AI analysis
  const aiOutput = await generateFeasibilityAnalysis({
    name: data.name,
    industry: data.industry,
    location: data.location,
    description: data.description,
    targetCapital: data.targetCapital,
    financialInputs: data.financialInputs,
  });

  // Calculate financial output
  const financialOutput = calculateFinancials(
    data.financialInputs,
    data.targetCapital,
    data.durationYears || 3
  );

  // Create project and increment usage in a transaction
  const project = await prisma.$transaction(async (tx) => {
    const newProject = await tx.project.create({
      data: {
        userId,
        name: data.name,
        industry: data.industry,
        location: data.location,
        currency: data.currency || "USD",
        targetCapital: data.targetCapital,
        durationYears: data.durationYears || 3,
        description: data.description,
        financialInputs: JSON.stringify(data.financialInputs),
        aiOutput: JSON.stringify(aiOutput),
        financialOutput: JSON.stringify(financialOutput),
      },
    });

    // Increment generations used (-1 = غير محدود للمستخدمين الجدد)
    await tx.userLimit.upsert({
      where: { userId },
      update: { generationsUsed: { increment: 1 } },
      create: {
        userId,
        generationsUsed: 1,
        generationsLimit: -1,
        resetAt: getNextMonthDate(),
      },
    });

    return newProject;
  });

  return parseProjectJSON(project);
}

// ——————————————————————————————————————————————
// Update Project
// ——————————————————————————————————————————————
export async function updateProject(
  projectId: string,
  userId: string,
  data: Partial<{
    name: string;
    industry: string;
    location: string;
    currency: string;
    targetCapital: number;
    durationYears: number;
    description: string;
    financialInputs: Record<string, any>;
  }>,
  actor?: ProjectActor
) {
  // Verify ownership
  const existing = await prisma.project.findUnique({
    where: { id: projectId },
  });

  if (!existing) {
    throw ApiError.notFound("دراسة الجدوى المطلوبة غير موجودة.");
  }

  if (existing.userId !== userId && !(await canAdminAccessUserProject(actor, existing.userId))) {
    throw ApiError.accessDenied("ليس لديك صلاحية تعديل هذه الدراسة.");
  }

  const updateData: any = { ...data };
  if (updateData.financialInputs) {
    updateData.financialInputs = JSON.stringify(updateData.financialInputs);
  }

  const updated = await prisma.project.update({
    where: { id: projectId },
    data: updateData,
  });

  return parseProjectJSON(updated);
}

// ——————————————————————————————————————————————
// Delete Project
// ——————————————————————————————————————————————
export async function deleteProject(projectId: string, userId: string, actor?: ProjectActor) {
  const existing = await prisma.project.findUnique({
    where: { id: projectId },
  });

  if (!existing) {
    throw ApiError.notFound("دراسة الجدوى المطلوبة غير موجودة.");
  }

  if (existing.userId !== userId && !(await canAdminAccessUserProject(actor, existing.userId))) {
    throw ApiError.accessDenied("ليس لديك صلاحية حذف هذه الدراسة.");
  }

  await prisma.project.delete({ where: { id: projectId } });

  return { message: "تم حذف دراسة الجدوى بنجاح." };
}

// ——————————————————————————————————————————————
// Share Project (toggle)
// ——————————————————————————————————————————————
export async function toggleShareProject(
  projectId: string,
  userId: string,
  isShared: boolean
) {
  const existing = await prisma.project.findUnique({
    where: { id: projectId },
  });

  if (!existing) {
    throw ApiError.notFound("دراسة الجدوى المطلوبة غير موجودة.");
  }

  if (existing.userId !== userId) {
    throw ApiError.accessDenied();
  }

  const shareToken = isShared
    ? `sha_${crypto.randomBytes(16).toString("hex")}`
    : null;

  const updated = await prisma.project.update({
    where: { id: projectId },
    data: { isShared, shareToken },
  });

  return {
    projectId: updated.id,
    isShared: updated.isShared,
    shareToken: updated.shareToken,
  };
}

// ——————————————————————————————————————————————
// Helpers
// ——————————————————————————————————————————————
function getNextMonthDate(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 1);
}

function calculateFinancials(
  inputs: Record<string, any>,
  targetCapital: number,
  durationYears: number
) {
  const rent = Number(inputs.rent) || 0;
  const salaries = Number(inputs.salaries) || 0;
  const marketing = Number(inputs.marketing) || 0;
  const supplies = Number(inputs.supplies) || 0;
  const averageOrderValue = Number(inputs.averageOrderValue) || 0;
  const estimatedOrdersPerMonth = Number(inputs.estimatedOrdersPerMonth) || 0;

  const monthlyFixedCosts = rent + salaries + marketing + supplies;
  const monthlyExpectedRevenue = averageOrderValue * estimatedOrdersPerMonth;
  const monthlyNetProfit = monthlyExpectedRevenue - monthlyFixedCosts;

  const breakEvenPointMonthly =
    monthlyNetProfit > 0
      ? Math.ceil(monthlyFixedCosts / (averageOrderValue - supplies / estimatedOrdersPerMonth || 1))
      : 0;

  const paybackPeriodMonths =
    monthlyNetProfit > 0 ? Math.ceil(targetCapital / monthlyNetProfit) : 0;

  // Simple IRR approximation
  const annualNetProfit = monthlyNetProfit * 12;
  const irr =
    targetCapital > 0
      ? parseFloat(((annualNetProfit / targetCapital) * 100).toFixed(1))
      : 0;

  // Simple NPV (discount rate 10%)
  const discountRate = 0.1;
  let npv = -targetCapital;
  for (let year = 1; year <= durationYears; year++) {
    npv += annualNetProfit / Math.pow(1 + discountRate, year);
  }
  npv = parseFloat(npv.toFixed(0));
  
  // Calculate project status based on ROI and profit
  const roi = targetCapital > 0 ? (annualNetProfit / targetCapital) * 100 : 0;
  let status = 'مخاطرة عالية';
  if (monthlyNetProfit > 0) {
    status = roi > 20 ? 'ممتاز' : 'جيد';
  }

  return {
    monthlyFixedCosts,
    monthlyExpectedRevenue,
    monthlyNetProfit,
    breakEvenPointMonthly,
    paybackPeriodMonths,
    irr,
    npv,
    roi,
    status,
  };
}

function parseProjectJSON(project: any) {
  if (!project) return project;
  const parsed = { ...project };
  if (typeof parsed.financialInputs === 'string') {
    try { parsed.financialInputs = JSON.parse(parsed.financialInputs); } catch(e) {}
  }
  if (typeof parsed.aiOutput === 'string') {
    try { parsed.aiOutput = JSON.parse(parsed.aiOutput); } catch(e) {}
  }
  if (typeof parsed.financialOutput === 'string') {
    try { parsed.financialOutput = JSON.parse(parsed.financialOutput); } catch(e) {}
  }
  return parsed;
}
