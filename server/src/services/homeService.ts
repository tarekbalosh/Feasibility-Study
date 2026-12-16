import { prisma } from "../config/prisma";
import {
  type Actor,
  departmentListWhere,
  memberPlanTaskWhere,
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
        where: actor.isAdmin ? undefined : { workspaceMemberId: actor.memberId },
        take: 5,
        select: { workspaceMember: { select: memberSelect } },
      },
      _count: {
        select: {
          members: actor.isAdmin ? true : { where: { workspaceMemberId: actor.memberId } },
          goals: actor.isAdmin ? true : { where: { tasks: { some: memberPlanTaskWhere(actor) } } },
        },
      },
      tasks: {
        where: actor.isAdmin ? undefined : memberPlanTaskWhere(actor),
        select: { weight: true, progress: true, status: true, dueDate: true },
      },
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
  const wsMembersCount = actor.isAdmin ? activeWsMembers.length : 1;
  const visibleMembers = actor.isAdmin
    ? activeWsMembers
    : activeWsMembers.filter((m) => m.id === actor.memberId);

  // استعلام الأهداف والمهام المصرح بها (SWOT + خطط رسمية)
  const [swotGoalsWithTasks, planGoalsWithTasks] = await Promise.all([
    prisma.swotCustomGoal.findMany({
      where: {
        toolRun: { workspaceId: actor.workspaceId },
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
    }),
    prisma.planGoal.findMany({
      where: {
        plan: { workspaceId: actor.workspaceId },
        ...(actor.isAdmin ? {} : { tasks: { some: memberPlanTaskWhere(actor) } }),
      },
      include: {
        plan: { select: { id: true, name: true, departmentId: true } },
        tasks: {
          where: actor.isAdmin ? undefined : memberPlanTaskWhere(actor),
          orderBy: { dueDate: "asc" },
          select: {
            id: true,
            goalId: true,
            title: true,
            dueDate: true,
            assigneeMemberId: true,
            assigneeName: true,
            followerMemberId: true,
            followerName: true,
            weight: true,
            cost: true,
            priority: true,
            status: true,
            progress: true,
          },
        },
      },
    }),
  ]);

  const mappedPlanGoals: SwotGoalInput[] = planGoalsWithTasks.map((pg) => ({
    id: pg.id,
    goalText: pg.title,
    toolRun: {
      id: pg.plan.id,
      title: pg.plan.name,
      departmentId: pg.departmentId ?? pg.plan.departmentId,
      planId: pg.plan.id,
    },
    tasks: pg.tasks.map((t) => ({
      id: t.id,
      goalId: pg.id,
      title: t.title,
      dueDate: t.dueDate,
      assignee: t.assigneeMemberId || t.assigneeName || "",
      follower: t.followerMemberId || t.followerName || "",
      weight: t.weight ?? 1,
      cost: t.cost ?? 0,
      currency: "SAR",
      priority: t.priority,
      status: t.status === "done" ? "completed" : t.status === "todo" ? "not_started" : t.status,
      progress: t.status === "done" ? 100 : t.progress,
    })),
  }));

  const goalsWithTasks = [
    ...(swotGoalsWithTasks as unknown as SwotGoalInput[]),
    ...mappedPlanGoals,
  ];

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
