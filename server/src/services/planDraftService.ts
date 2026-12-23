import OpenAI from "openai";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/ApiError";
import { logger } from "../utils/logger";
import type { Actor } from "./accessService";
import { createTask, getPlan } from "./planService";

export interface DraftContextInput {
  onlyEmptyGoals?: boolean;
  availableResources?: string;
  teamSkills?: string;
  teamAvailability?: string;
}

export interface DraftSuggestedTask {
  title: string;
  description?: string | null;
  dueDate: string | null;
  priority: "low" | "medium" | "high";
  weight: number;
  cost: number | null;
  assigneeMemberId: string | null;
  assigneeName: string | null;
  followerMemberId: string | null;
  followerName: string | null;
  note?: string | null;
}

export interface DraftGoalBlock {
  goalId: string;
  goalTitle: string;
  goalDescription: string | null;
  existingTasksCount: number;
  suggestedTasks: DraftSuggestedTask[];
}

export interface PlanDraftResult {
  planId: string;
  planName: string;
  source: "ai" | "fallback";
  missingInfo: string[];
  availableMembers: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
  }>;
  goals: DraftGoalBlock[];
}

const aiTaskSchema = z.object({
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(500).nullable().optional(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  weight: z.number().min(0).max(100).default(25),
  cost: z.number().min(0).nullable().optional(),
  assigneeMemberId: z.string().nullable().optional(),
  followerMemberId: z.string().nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
});

const aiDraftSchema = z.object({
  goals: z.array(
    z.object({
      goalId: z.string(),
      suggestedTasks: z.array(aiTaskSchema).max(6),
    })
  ),
  missingInfo: z.array(z.string().trim().min(2).max(300)).optional(),
});

const applyDraftSchema = z.object({
  tasks: z
    .array(
      z.object({
        goalId: z.string().uuid(),
        title: z.string().trim().min(1).max(200),
        description: z.string().trim().max(2000).nullable().optional(),
        dueDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .nullable()
          .optional(),
        priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
        weight: z.number().min(0).max(100).nullable().optional(),
        cost: z.number().min(0).nullable().optional(),
        assigneeMemberId: z.string().uuid().nullable().optional(),
        assigneeName: z.string().trim().max(120).nullable().optional(),
        followerMemberId: z.string().uuid().nullable().optional(),
        followerName: z.string().trim().max(120).nullable().optional(),
      })
    )
    .min(1)
    .max(100),
});

function formatDateIso(date: Date | null | undefined): string | null {
  if (!date) return null;
  try {
    return date.toISOString().slice(0, 10);
  } catch {
    return null;
  }
}

function buildFallbackTasks(
  goalTitle: string,
  goalDueDate: Date | null,
  planEndDate: Date | null,
  hasResources: boolean
): DraftSuggestedTask[] {
  const refDate = formatDateIso(goalDueDate || planEndDate);
  const shortTitle = goalTitle.length > 60 ? `${goalTitle.slice(0, 60)}…` : goalTitle;
  return [
    {
      title: `تحديد نطاق العمل والمتطلبات لتحقيق: ${shortTitle}`,
      description: "توثيق الخطوات المطلوبة ومعايير النجاح والجهات المعنية قبل بدء التنفيذ.",
      dueDate: refDate,
      priority: "high",
      weight: 25,
      cost: null,
      assigneeMemberId: null,
      assigneeName: null,
      followerMemberId: null,
      followerName: null,
      note: hasResources
        ? "مهمة مقترحة مبدئيًا — راجع التكلفة والمسؤول والمهلة قبل الاعتماد."
        : "التكلفة والمسؤول تُركا فارغَين لعدم توفر بيانات كافية.",
    },
    {
      title: `تنفيذ الأنشطة الرئيسية المرتبطة بـ: ${shortTitle}`,
      description: "العمل الميداني أو التشغيلي الأساسي وتحديث نسبة التقدم أسبوعيًا.",
      dueDate: refDate,
      priority: "high",
      weight: 50,
      cost: null,
      assigneeMemberId: null,
      assigneeName: null,
      followerMemberId: null,
      followerName: null,
      note: "عدّل المسؤول والمتابع والموعد وفق توفّر الفريق الفعلي.",
    },
    {
      title: `مراجعة النتائج وقياس مؤشر الأداء لـ: ${shortTitle}`,
      description: "تقييم المخرجات الفعلية ومقارنتها بالمستهدف وتوثيق التحسينات.",
      dueDate: refDate,
      priority: "medium",
      weight: 25,
      cost: null,
      assigneeMemberId: null,
      assigneeName: null,
      followerMemberId: null,
      followerName: null,
      note: null,
    },
  ];
}

function normalizeWeights(tasks: DraftSuggestedTask[]): DraftSuggestedTask[] {
  if (tasks.length === 0) return tasks;
  const total = tasks.reduce((sum, t) => sum + Math.max(0, Math.round(t.weight || 0)), 0);
  if (total === 100) return tasks;
  const base = Math.floor(100 / tasks.length);
  const remainder = 100 - base * tasks.length;
  return tasks.map((t, idx) => ({
    ...t,
    weight: base + (idx === 0 ? remainder : 0),
  }));
}

export async function generatePlanDraft(
  actor: Actor,
  planId: string,
  context: DraftContextInput = {}
): Promise<PlanDraftResult> {
  // التحقق من وجود الخطة وصلاحية التعديل عليها
  const planView = await getPlan(actor, planId);
  if (!planView?.access?.canEditContent) {
    throw ApiError.accessDenied("صلاحيتك في هذه الخطة لا تسمح بتوليد أو إضافة مهام.");
  }

  const [workspace, plan, members] = await Promise.all([
    prisma.workspace.findUnique({
      where: { id: actor.workspaceId },
      select: { id: true, name: true, industry: true },
    }),
    prisma.plan.findUnique({
      where: { id: planId },
      include: {
        department: { select: { id: true, name: true } },
        goals: {
          orderBy: { order: "asc" },
          include: {
            _count: { select: { tasks: true } },
          },
        },
      },
    }),
    prisma.workspaceMember.findMany({
      where: {
        workspaceId: actor.workspaceId,
        status: "active",
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { joinedAt: "asc" },
    }),
  ]);

  if (!plan) {
    throw ApiError.notFound("الخطة غير موجودة.");
  }

  const onlyEmpty = context.onlyEmptyGoals !== false;
  const targetGoals = onlyEmpty
    ? plan.goals.filter((g) => g._count.tasks === 0)
    : plan.goals;

  if (targetGoals.length === 0) {
    throw ApiError.badRequest(
      onlyEmpty
        ? "جميع أهداف الخطة تحتوي على مهام بالفعل. يمكنك اختيار تضمين كل الأهداف إن أردت مسودة إضافية."
        : "لا توجد أهداف في هذه الخطة بعد. أضف هدفًا واحدًا على الأقل قبل توليد المسودة."
    );
  }

  const availableMembers = members.map((m) => ({
    id: m.id,
    name: m.user?.name?.trim() || m.email,
    email: m.email,
    role: m.role,
  }));
  const memberMap = new Map(availableMembers.map((m) => [m.id, m]));

  // حصر المعلومات الناقصة فعليًا بدل تخمينها
  const missingInfo: string[] = [];
  if (!workspace?.industry?.trim()) {
    missingInfo.push("قطاع/نشاط الشركة غير محدد في بيانات مساحة العمل.");
  }
  if (!plan.endDate) {
    missingInfo.push("تاريخ نهاية الخطة غير محدد (المواعيد المقترحة تحتاج مراجعة وتحديدًا يدويًا).");
  }
  if (availableMembers.length === 0) {
    missingInfo.push("لا يوجد أعضاء نشطون في مساحة العمل لإسناد المسؤولية والمتابعة.");
  }
  if (!context.availableResources?.trim()) {
    missingInfo.push("الموارد المالية والميزانية المتاحة غير محددة؛ تُركت تكلفة المهمة فارغة بدل تخمين أرقام غير دقيقة.");
  }
  if (!context.teamSkills?.trim()) {
    missingInfo.push("مهارات الموظفين وتخصصاتهم غير مسجلة في المنصة (تم اقتراح المهام دون افتراض مهارات غير معروفة).");
  }
  if (!context.teamAvailability?.trim()) {
    missingInfo.push("بيانات توفّر الموظفين وساعات عملهم غير متوفرة (يرجى مراجعة توزيع المسؤوليات والمواعيد).");
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  const hasResources = Boolean(context.availableResources?.trim());

  let source: "ai" | "fallback" = "fallback";
  let goalBlocks: DraftGoalBlock[] = [];

  if (apiKey) {
    try {
      const openai = new OpenAI({ apiKey, timeout: 45000 });
      const systemPrompt = [
        "أنت مستشار تخطيط تشغيلي عربي خبير.",
        "مهمتك اقتراح مسودة مهام تنفيذية عملية ومحددة لكل هدف من أهداف الخطة اعتمادًا فقط على بيانات الشركة المتاحة.",
        "قواعد صارمة:",
        "1. لا تخترع أي معلومات غير موجودة في البيانات.",
        "2. لا تخمّن تكلفة المهمة إذا لم تتوفر ميزانية أو موارد — أعدها null.",
        "3. لا تُسند assigneeMemberId أو followerMemberId إلا من قائمة الأعضاء الفعليين المرفقة، وإذا لم تتوفر معلومات مهارات أو توفّر فأعدها null أو اختر بحذر مع توضيح ذلك في note.",
        "4. اجعل مجموع أوزان المهام لكل هدف يساوي 100.",
        "5. اقترح 2 إلى 4 مهام واضحة وقابلة للتنفيذ لكل هدف باللغة العربية الفصحى الواضحة.",
        "6. أعد JSON فقط بالهيكل المطلوب بدون أي نص خارجه.",
      ].join("\n");

      const payloadForAi = {
        company: {
          name: workspace?.name || "غير محدد",
          industry: workspace?.industry || null,
        },
        plan: {
          name: plan.name,
          description: plan.description || null,
          department: plan.department?.name || null,
          startDate: formatDateIso(plan.startDate),
          endDate: formatDateIso(plan.endDate),
        },
        additionalContextFromUser: {
          availableResources: context.availableResources?.trim() || null,
          teamSkills: context.teamSkills?.trim() || null,
          teamAvailability: context.teamAvailability?.trim() || null,
        },
        teamMembers: availableMembers,
        goals: targetGoals.map((g) => ({
          goalId: g.id,
          title: g.title,
          description: g.description || null,
          dueDate: formatDateIso(g.dueDate),
        })),
        requiredOutputFormat: {
          goals: [
            {
              goalId: "UUID",
              suggestedTasks: [
                {
                  title: "عنوان المهمة",
                  description: "وصف مختصر",
                  dueDate: "YYYY-MM-DD أو null",
                  priority: "low | medium | high",
                  weight: 50,
                  cost: "number أو null",
                  assigneeMemberId: "member id أو null",
                  followerMemberId: "member id أو null",
                  note: "ملاحظة أو افتراض يحتاج مراجعة",
                },
              ],
            },
          ],
          missingInfo: ["معلومة ناقصة إضافية إن وجدت"],
        },
      };

      const completion = await openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: JSON.stringify(payloadForAi) },
        ],
      });

      const content = completion.choices[0]?.message?.content;
      if (content) {
        const parsedJson = JSON.parse(content);
        const validated = aiDraftSchema.safeParse(parsedJson);
        if (validated.success) {
          source = "ai";
          if (validated.data.missingInfo?.length) {
            for (const item of validated.data.missingInfo) {
              if (!missingInfo.includes(item)) missingInfo.push(item);
            }
          }

          const aiGoalsMap = new Map(
            validated.data.goals.map((g) => [g.goalId, g.suggestedTasks])
          );

          goalBlocks = targetGoals.map((g) => {
            const rawTasks = aiGoalsMap.get(g.id) ?? [];
            const sanitized: DraftSuggestedTask[] = (
              rawTasks.length > 0
                ? rawTasks
                : buildFallbackTasks(g.title, g.dueDate, plan.endDate, hasResources)
            ).map((t) => {
              const assignee = t.assigneeMemberId ? memberMap.get(t.assigneeMemberId) : undefined;
              const follower = t.followerMemberId ? memberMap.get(t.followerMemberId) : undefined;
              return {
                title: t.title,
                description: t.description ?? null,
                dueDate: t.dueDate ?? formatDateIso(g.dueDate || plan.endDate),
                priority: t.priority ?? "medium",
                weight: typeof t.weight === "number" ? t.weight : 25,
                cost: hasResources && typeof t.cost === "number" ? t.cost : null,
                assigneeMemberId: assignee?.id ?? null,
                assigneeName: assignee?.name ?? null,
                followerMemberId: follower?.id ?? null,
                followerName: follower?.name ?? null,
                note: t.note ?? null,
              };
            });

            return {
              goalId: g.id,
              goalTitle: g.title,
              goalDescription: g.description,
              existingTasksCount: g._count.tasks,
              suggestedTasks: normalizeWeights(sanitized),
            };
          });
        }
      }
    } catch (error) {
      logger.warn("AI plan draft generation failed; using structured fallback", {
        planId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (goalBlocks.length === 0) {
    if (!apiKey) {
      missingInfo.push("مفتاح الذكاء الاصطناعي غير مفعّل حاليًا؛ تم إنشاء مسودة هيكلية أولية لتعديلها واعتمادها.");
    }
    goalBlocks = targetGoals.map((g) => ({
      goalId: g.id,
      goalTitle: g.title,
      goalDescription: g.description,
      existingTasksCount: g._count.tasks,
      suggestedTasks: buildFallbackTasks(g.title, g.dueDate, plan.endDate, hasResources),
    }));
  }

  return {
    planId: plan.id,
    planName: plan.name,
    source,
    missingInfo,
    availableMembers,
    goals: goalBlocks,
  };
}

export async function applyPlanDraft(actor: Actor, planId: string, body: unknown) {
  const parsed = applyDraftSchema.safeParse(body);
  if (!parsed.success) {
    throw ApiError.badRequest("بيانات المسودة غير صالحة. يرجى مراجعة الحقول والمحاولة مجددًا.");
  }

  // التحقق من تبعية جميع الأهداف لهذه الخطة قبل الإنشاء
  const goalIds = Array.from(new Set(parsed.data.tasks.map((t) => t.goalId)));
  const validGoals = await prisma.planGoal.findMany({
    where: {
      planId,
      id: { in: goalIds },
    },
    select: { id: true },
  });
  const validGoalSet = new Set(validGoals.map((g) => g.id));
  const invalidGoal = goalIds.find((id) => !validGoalSet.has(id));
  if (invalidGoal) {
    throw ApiError.badRequest("أحد الأهداف المختارة لا يتبع لهذه الخطة.");
  }

  const created = [];
  for (const t of parsed.data.tasks) {
    const task = await createTask(actor, planId, {
      goalId: t.goalId,
      title: t.title,
      description: t.description ?? undefined,
      dueDate: t.dueDate ?? undefined,
      priority: t.priority,
      status: "todo",
      progress: 0,
      weight: t.weight ?? undefined,
      cost: t.cost ?? undefined,
      assigneeMemberId: t.assigneeMemberId ?? undefined,
      assigneeName: t.assigneeName ?? undefined,
      followerMemberId: t.followerMemberId ?? undefined,
      followerName: t.followerName ?? undefined,
    });
    created.push(task);
  }

  return {
    createdCount: created.length,
    tasks: created,
  };
}
