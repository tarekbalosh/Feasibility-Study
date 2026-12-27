import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { canViewTask } from "../services/accessService";
import { cleanCustomSourceLabel, resolveCanonicalCustomLabel } from "../services/planService";

export const getGoalsBySwotAnalysisId = async (req: Request, res: Response) => {
  try {
    const { swotAnalysisId } = req.params;
    const workspaceId = req.workspace?.id;
    const actor = req.actor;

    if (!workspaceId || !actor) {
      return res.status(401).json({ message: "Workspace required." });
    }

    const toolRun = await prisma.toolRun.findFirst({
      where: {
        workspaceId,
        toolSlug: "swot",
        OR: [
          { id: swotAnalysisId },
          { output: { contains: swotAnalysisId } }
        ]
      }
    });

    if (!toolRun) {
      return res.status(200).json({ goals: [] });
    }

    if (actor.isAdmin) {
      const goals = await prisma.swotCustomGoal.findMany({
        where: { swotAnalysisId: toolRun.id },
        orderBy: { createdAt: 'asc' }
      });
      return res.status(200).json({ goals });
    }

    const rawGoals = await prisma.swotCustomGoal.findMany({
      where: { swotAnalysisId: toolRun.id },
      include: { tasks: { select: { assignee: true, follower: true } } },
      orderBy: { createdAt: 'asc' }
    });
    const goals = rawGoals
      .filter((g) => g.tasks.some((t) => canViewTask(actor, { assigneeName: t.assignee, followerName: t.follower })))
      .map(({ tasks: _ignored, ...goal }) => goal);

    return res.status(200).json({ goals });
  } catch (error) {
    console.error("Error fetching swot goals:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const createGoal = async (req: Request, res: Response) => {
  try {
    const { swotAnalysisId } = req.params;
    const workspaceId = req.workspace?.id;
    const userId = req.user?.userId;
    if (!req.actor?.isAdmin) {
      return res.status(403).json({ message: "إنشاء الأهداف متاح للمالك والمدير فقط." });
    }
    const {
      goalText,
      sourceType,
      toolSlug,
      departmentId,
      referenceDetail,
      linkedStrengths,
      linkedWeaknesses,
      linkedOpportunities,
      linkedThreats,
    } = req.body;

    if (!workspaceId || !userId) {
      return res.status(401).json({ message: "Workspace and User required." });
    }

    if (!goalText || typeof goalText !== "string") {
      return res.status(400).json({ message: "goalText is required and must be a string." });
    }

    let toolRun = await prisma.toolRun.findFirst({
      where: {
        workspaceId,
        toolSlug: "swot",
        OR: [
          { id: swotAnalysisId },
          { output: { contains: swotAnalysisId } }
        ]
      }
    });

    if (!toolRun) {
      toolRun = await prisma.toolRun.create({
        data: {
          workspaceId,
          userId,
          toolSlug: "swot",
          title: "تحليل SWOT",
          input: "{}",
          output: JSON.stringify({ id: swotAnalysisId }),
        }
      });
    }

    const existingGoal = await prisma.swotCustomGoal.findFirst({
      where: { swotAnalysisId: toolRun.id, goalText },
      orderBy: { createdAt: 'asc' },
    });
    if (existingGoal) {
      return res.status(200).json({ goal: existingGoal });
    }

    const normalizedSourceType =
      sourceType === "management" || sourceType === "kpi" || sourceType === "custom" ? sourceType : "tool";
    const normalizedToolSlug =
      normalizedSourceType === "tool" ? (typeof toolSlug === "string" && toolSlug.trim() ? toolSlug.trim() : "swot") : null;

    let resolvedDeptId: string | null =
      typeof departmentId === "string" && departmentId.trim() ? departmentId.trim() : null;
    let resolvedDeptName: string | null = null;
    if (resolvedDeptId) {
      const dept = await prisma.department.findFirst({
        where: { id: resolvedDeptId, workspaceId },
        select: { id: true, name: true },
      });
      if (dept) {
        resolvedDeptId = dept.id;
        resolvedDeptName = dept.name;
      } else {
        resolvedDeptId = null;
      }
    }

    // وراثة القسم من تحليل SWOT الأب تلقائياً إذا لم يُحدَّد قسم صريح للهدف
    if (!resolvedDeptId && toolRun.departmentId) {
      const parentDept = await prisma.department.findFirst({
        where: { id: toolRun.departmentId, workspaceId },
        select: { id: true, name: true },
      });
      if (parentDept) {
        resolvedDeptId = parentDept.id;
        resolvedDeptName = parentDept.name;
      }
    }

    let finalDetail: string | null =
      typeof referenceDetail === "string" && referenceDetail.trim()
        ? referenceDetail.trim().slice(0, 300)
        : null;
    if (normalizedSourceType === "custom") {
      if (!cleanCustomSourceLabel(finalDetail)) {
        return res.status(400).json({ message: "اسم المرجع المخصص مطلوب." });
      }
      finalDetail = await resolveCanonicalCustomLabel(workspaceId, finalDetail!);
    } else if (normalizedSourceType === "management" && resolvedDeptName) {
      finalDetail = resolvedDeptName;
    }

    const goal = await prisma.swotCustomGoal.create({
      data: {
        swotAnalysisId: toolRun.id,
        departmentId: resolvedDeptId,
        goalText,
        sourceType: normalizedSourceType,
        toolSlug: normalizedToolSlug,
        referenceDetail: finalDetail,
        linkedStrengths: linkedStrengths || [],
        linkedWeaknesses: linkedWeaknesses || [],
        linkedOpportunities: linkedOpportunities || [],
        linkedThreats: linkedThreats || [],
      }
    });

    return res.status(201).json({ goal });
  } catch (error) {
    console.error("Error creating swot goal:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const updateGoal = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const workspaceId = req.workspace?.id;
    const {
      goalText,
      sourceType,
      toolSlug,
      departmentId,
      referenceDetail,
      linkedStrengths,
      linkedWeaknesses,
      linkedOpportunities,
      linkedThreats,
    } = req.body;

    if (!workspaceId) {
      return res.status(401).json({ message: "Workspace required." });
    }
    if (!req.actor?.isAdmin) {
      return res.status(403).json({ message: "تعديل الأهداف متاح للمالك والمدير فقط." });
    }

    const goalToUpdate = await prisma.swotCustomGoal.findUnique({
      where: { id },
      include: { toolRun: true }
    });

    if (!goalToUpdate || goalToUpdate.toolRun.workspaceId !== workspaceId) {
       return res.status(404).json({ message: "Goal not found or access denied." });
    }

    const normalizedSourceType =
      sourceType === "management" || sourceType === "kpi" || sourceType === "tool" || sourceType === "custom"
        ? sourceType
        : undefined;

    let nextDeptId: string | null | undefined = undefined;
    let resolvedDeptName: string | null = null;
    if (departmentId !== undefined) {
      if (typeof departmentId === "string" && departmentId.trim()) {
        const dept = await prisma.department.findFirst({
          where: { id: departmentId.trim(), workspaceId },
          select: { id: true, name: true },
        });
        if (!dept) {
          return res.status(404).json({ message: "القسم المختار غير موجود." });
        }
        nextDeptId = dept.id;
        resolvedDeptName = dept.name;
      } else {
        nextDeptId = null;
      }
    }

    const effectiveSourceType = normalizedSourceType ?? goalToUpdate.sourceType;
    let nextReferenceDetail: string | null | undefined =
      referenceDetail !== undefined
        ? typeof referenceDetail === "string" && referenceDetail.trim()
          ? referenceDetail.trim().slice(0, 300)
          : null
        : undefined;
    if (effectiveSourceType === "custom" && nextReferenceDetail !== undefined) {
      if (!cleanCustomSourceLabel(nextReferenceDetail)) {
        return res.status(400).json({ message: "اسم المرجع المخصص مطلوب." });
      }
      nextReferenceDetail = await resolveCanonicalCustomLabel(workspaceId, nextReferenceDetail!);
    } else if (effectiveSourceType === "management" && resolvedDeptName) {
      nextReferenceDetail = resolvedDeptName;
    }

    const updatedGoal = await prisma.swotCustomGoal.update({
      where: { id },
      data: {
        goalText,
        ...(nextDeptId !== undefined ? { departmentId: nextDeptId } : {}),
        ...(normalizedSourceType
          ? {
              sourceType: normalizedSourceType,
              toolSlug: normalizedSourceType === "tool" ? (toolSlug || "swot") : null,
            }
          : {}),
        ...(nextReferenceDetail !== undefined ? { referenceDetail: nextReferenceDetail } : {}),
        linkedStrengths: linkedStrengths || [],
        linkedWeaknesses: linkedWeaknesses || [],
        linkedOpportunities: linkedOpportunities || [],
        linkedThreats: linkedThreats || [],
      }
    });

    return res.status(200).json({ goal: updatedGoal });
  } catch (error) {
    console.error("Error updating swot goal:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const deleteGoal = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const workspaceId = req.workspace?.id;

    if (!workspaceId) {
      return res.status(401).json({ message: "Workspace required." });
    }
    if (!req.actor?.isAdmin) {
      return res.status(403).json({ message: "حذف الأهداف متاح للمالك والمدير فقط." });
    }
    
    const goalToDelete = await prisma.swotCustomGoal.findUnique({
      where: { id },
      include: { toolRun: true }
    });

    if (!goalToDelete || goalToDelete.toolRun.workspaceId !== workspaceId) {
       return res.status(404).json({ message: "Goal not found or access denied." });
    }

    await prisma.swotCustomGoal.delete({
      where: { id }
    });

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("Error deleting swot goal:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};
