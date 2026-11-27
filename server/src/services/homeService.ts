import { prisma } from "../config/prisma";
import {
  type Actor,
  departmentListWhere,
  planListWhere,
  projectListWhere,
} from "./accessService";
import { memberSelect } from "./orgHelpers";
import { buildHomeDashboard, type SwotGoalInput } from "./homeBuilder";

/**
 * خدمة جلب بيانات الصفحة الرئيسية من قاعدة البيانات وتمريرها للمنشئ
 */
export async function getHomeDashboard(actor: Actor) {
  const currentMember = await prisma.workspaceMember.findUnique({
    where: { id: actor.memberId },
    select: {
      id: true,
      email: true,
      role: true,
      user: { select: { id: true, name: true } },
    },
  });

  const departments = await prisma.department.findMany({
    where: departmentListWhere(actor),
    select: {
      id: true,
      name: true,
      color: true,
      icon: true,
      _count: { select: { members: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const plans = await prisma.plan.findMany({
    where: planListWhere(actor),
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      name: true,
      status: true,
      endDate: true,
      departmentId: true,
      department: { select: { id: true, name: true, color: true, icon: true } },
      members: {
        take: 5,
        select: { workspaceMember: { select: memberSelect } },
      },
      _count: { select: { members: true, goals: true } },
      tasks: { select: { weight: true, progress: true, status: true, dueDate: true } },
    },
  });

  const [projectsCount, recentProjects] = await Promise.all([
    prisma.toolRun.count({ where: projectListWhere(actor) }),
    prisma.toolRun.findMany({
      where: projectListWhere(actor),
      orderBy: { updatedAt: "desc" },
      take: 6,
      select: {
        id: true,
        title: true,
        toolSlug: true,
        updatedAt: true,
        user: { select: { id: true, name: true } },
        department: { select: { id: true, name: true, color: true } },
        plan: { select: { id: true, name: true } },
      },
    }),
  ]);

  const wsMembers = await prisma.workspaceMember.findMany({
    where: {
      workspaceId: actor.workspaceId,
    },
    select: {
      ...memberSelect,
      status: true,
      departmentMemberships: { select: { departmentId: true } },
    },
    orderBy: { joinedAt: "asc" },
  });

  const activeWsMembers = wsMembers.filter((m) => m.status === "active");
  const wsMembersCount = activeWsMembers.length;
  const visibleMembers = actor.isAdmin
    ? activeWsMembers
    : activeWsMembers.filter(
        (m) =>
          m.id === actor.memberId ||
          m.departmentMemberships.some((d) => actor.departmentIds.includes(d.departmentId))
      );

  // استعلام الأهداف والمهام المصرح بها
  const goalsWithTasks = await prisma.swotCustomGoal.findMany({
    where: {
      toolRun: actor.isAdmin
        ? { workspaceId: actor.workspaceId }
        : projectListWhere(actor),
    },
    include: {
      tasks: {
        orderBy: { dueDate: "asc" },
      },
      toolRun: {
        select: {
          id: true,
          title: true,
          departmentId: true,
          planId: true,
        },
      },
    },
  });

  return buildHomeDashboard({
    actor,
    currentMember,
    departments,
    plans,
    projectsCount,
    recentProjects,
    wsMembersCount,
    wsMembers,
    goals: goalsWithTasks as unknown as SwotGoalInput[],
    visibleMembers,
  });
}
