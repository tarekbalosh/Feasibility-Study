import apiClient from '@/lib/axios';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';

// ——————————————————————————————————————————————
// Types
// ——————————————————————————————————————————————

export interface UnifiedGoalTaskPreview {
  id: string;
  title: string;
  assigneeName: string | null;
  assigneeMemberId: string | null;
  followerName: string | null;
  followerMemberId: string | null;
  importance: 'normal' | 'medium' | 'high';
  status: 'not_started' | 'in_progress' | 'overdue' | 'completed';
  progress: number;
  dueDate: string | null;
  weight: number | null;
  cost: number | null;
  currency: string | null;
}

export interface UnifiedGoalItem {
  id: string;
  goalNumber: number;
  title: string;
  description: string | null;
  sourceType: 'tool' | 'management' | 'kpi' | 'custom';
  toolSlug: string | null;
  source: string;
  referenceType: string | null;
  referenceDetail: string | null;
  sourceRun: { id: string; title: string; toolSlug: string } | null;
  planId: string;
  planName: string;
  planSourceType: 'plan' | 'tool';
  departmentId: string | null;
  departmentName: string | null;
  tasksCount: number;
  tasksDone: number;
  progress: number;
  status: 'not_started' | 'in_progress' | 'completed';
  startDate: string | null;
  dueDate: string | null;
  createdAt: string;
  canEdit: boolean;
  canDelete: boolean;
  tasks: UnifiedGoalTaskPreview[];
}

export interface UnifiedPlanOption {
  id: string;
  name: string;
  sourceType: 'plan' | 'tool';
  toolSlug: string | null;
  departmentId: string | null;
  departmentName: string | null;
  canEditContent: boolean;
  startDate: string | null;
  endDate: string | null;
}

export interface GoalsListResponse {
  goals: UnifiedGoalItem[];
  allCount: number;
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  hasDepartments: boolean;
  plans: UnifiedPlanOption[];
  summary: {
    totalGoals: number;
    completedGoals: number;
    inProgressGoals: number;
    notStartedGoals: number;
    avgProgress: number;
  };
}

export interface UnifiedTaskItem {
  id: string;
  title: string;
  description: string | null;
  /** null للمهمة المستقلة */
  goalId: string | null;
  goalTitle: string | null;
  goalSourceType: 'tool' | 'management' | 'kpi' | 'custom' | 'standalone';
  goalToolSlug: string | null;
  goalSource: string;
  goalReferenceType: string | null;
  goalReferenceDetail: string | null;
  /** null للمهمة المستقلة التي لا تتبع خطة */
  planId: string | null;
  planName: string | null;
  planSourceType: 'plan' | 'tool' | null;
  /** true عندما لا ترتبط المهمة بأي هدف */
  isStandalone: boolean;
  departmentId: string | null;
  departmentName: string | null;
  assigneeMemberId: string | null;
  assigneeName: string | null;
  followerMemberId: string | null;
  followerName: string | null;
  importance: 'normal' | 'medium' | 'high';
  status: 'not_started' | 'in_progress' | 'overdue' | 'completed';
  progress: number;
  dueDate: string | null;
  weight: number | null;
  cost: number | null;
  currency: string | null;
  createdAt: string;
  canEdit: boolean;
  canEditProgress: boolean;
  canDelete: boolean;
  isMine: boolean;
}

export interface TaskCountsResponse {
  all: number;
  mine: number;
  overdue: number;
  completed: number;
  inProgress: number;
  notStarted: number;
}

export interface TaskMetaResponse {
  plans: UnifiedPlanOption[];
  goals: Array<{
    id: string;
    goalNumber: number;
    title: string;
    planId: string;
    planName: string;
    planSourceType: 'plan' | 'tool';
    source: string;
    sourceType: 'tool' | 'management' | 'kpi' | 'custom';
    referenceDetail: string | null;
    canEdit: boolean;
    tasksCount?: number;
    currentWeightSum?: number;
  }>;
}

export interface TasksListResponse {
  tasks: UnifiedTaskItem[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  plans?: UnifiedPlanOption[];
  goals?: TaskMetaResponse['goals'];
  counts?: TaskCountsResponse;
}

export interface GoalQueryParams {
  q?: string;
  source?: string;
  planId?: string;
  departmentId?: string;
  status?: string;
  start?: string;
  end?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface TaskQueryParams {
  q?: string;
  tab?: 'all' | 'mine' | 'overdue';
  assignee?: string;
  status?: string;
  importance?: string;
  planId?: string;
  goalId?: string;
  /** تصفية: مرتبطة بهدف أو مستقلة */
  linkType?: TaskLinkType;
  source?: string;
  departmentId?: string;
  start?: string;
  end?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

/** نوع ارتباط المهمة: مرتبطة بهدف أو مهمة مستقلة */
export type TaskLinkType = 'goal' | 'standalone';

// ——————————————————————————————————————————————
// API Functions
// ——————————————————————————————————————————————

export const getGoals = async (
  params?: GoalQueryParams,
  signal?: AbortSignal
): Promise<GoalsListResponse> => {
  const res = await apiClient.get<{ data: GoalsListResponse }>('/goals', {
    params,
    signal,
    skipToast: true,
  });
  return res.data.data;
};

export const exportGoalsExcel = async (params?: GoalQueryParams): Promise<Blob> => {
  const res = await apiClient.get<Blob>('/goals/export', {
    params,
    responseType: 'blob',
  });
  return res.data;
};

export const getCustomGoalSources = async (signal?: AbortSignal): Promise<string[]> => {
  const res = await apiClient.get<{ data: string[] }>('/goals/custom-sources', {
    signal,
    skipToast: true,
  });
  return Array.isArray(res.data?.data) ? res.data.data : [];
};

export interface CreateGoalPayload {
  planId?: string;
  newPlanName?: string;
  departmentId?: string | null;
  title: string;
  description?: string | null;
  source: string;
  sourceType?: 'tool' | 'management' | 'kpi' | 'custom';
  toolSlug?: string | null;
  referenceType?: string | null;
  referenceDetail?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
}

export const createGoal = async (payload: CreateGoalPayload) => {
  const res = await apiClient.post('/goals', payload);
  return res.data;
};

export const updateGoal = async (id: string, payload: Partial<CreateGoalPayload> & { status?: string }) => {
  const res = await apiClient.patch(`/goals/${id}`, payload);
  return res.data;
};

export const deleteGoal = async (id: string) => {
  const res = await apiClient.delete(`/goals/${id}`);
  return res.data;
};

export const getTasks = async (
  params?: TaskQueryParams,
  signal?: AbortSignal
): Promise<TasksListResponse> => {
  const res = await apiClient.get<{ data: TasksListResponse }>('/tasks', {
    params,
    signal,
    skipToast: true,
  });
  return res.data.data;
};

export const getTaskCounts = async (signal?: AbortSignal): Promise<TaskCountsResponse> => {
  const res = await apiClient.get<{ data: TaskCountsResponse }>('/tasks/counts', {
    signal,
    skipToast: true,
  });
  return res.data.data;
};

export const getTaskMeta = async (signal?: AbortSignal): Promise<TaskMetaResponse> => {
  const res = await apiClient.get<{ data: TaskMetaResponse }>('/tasks/meta', {
    signal,
    skipToast: true,
  });
  return res.data.data;
};

export const exportTasksExcel = async (params?: TaskQueryParams): Promise<Blob> => {
  const res = await apiClient.get<Blob>('/tasks/export', {
    params,
    responseType: 'blob',
  });
  return res.data;
};

export interface TaskAssigneePayload {
  memberId?: string | null;
  name?: string | null;
  email?: string | null;
  invite?: boolean;
}

export interface CreateTaskPayload {
  /** الافتراضي 'goal' — عند 'standalone' يجب ألا يُرسل goalId */
  linkType?: TaskLinkType;
  goalId?: string | null;
  title?: string;
  titles?: string[];
  description?: string | null;
  assigneeMemberId?: string | null;
  assigneeName?: string | null;
  assigneeEmail?: string | null;
  assignees?: TaskAssigneePayload[];
  followerMemberId?: string | null;
  followerName?: string | null;
  dueDate: string;
  importance?: 'normal' | 'medium' | 'high';
  status?: 'not_started' | 'in_progress' | 'completed';
  progress?: number;
  weight?: number | null;
  cost?: number | null;
  currency?: string | null;
}

export const createTask = async (payload: CreateTaskPayload) => {
  const res = await apiClient.post('/tasks', payload);
  return res.data;
};

export const updateTask = async (
  id: string,
  payload: Partial<{
    linkType: TaskLinkType;
    goalId: string | null;
    title: string;
    description: string | null;
    assigneeMemberId: string | null;
    assigneeName: string | null;
    followerMemberId: string | null;
    followerName: string | null;
    dueDate: string | null;
    importance: 'normal' | 'medium' | 'high';
    status: 'not_started' | 'in_progress' | 'overdue' | 'completed';
    progress: number;
    weight: number | null;
    cost: number | null;
  }>
) => {
  const res = await apiClient.patch(`/tasks/${id}`, payload);
  return res.data;
};

export const deleteTask = async (id: string) => {
  const res = await apiClient.delete(`/tasks/${id}`);
  return res.data;
};

// ——————————————————————————————————————————————
// React Query Hooks
// ——————————————————————————————————————————————

export const useWorkspaceGoals = (params?: GoalQueryParams, enabled = true) =>
  useQuery({
    queryKey: ['workspace-goals', params ?? {}],
    queryFn: ({ signal }) => getGoals(params, signal),
    enabled,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    retry: 1,
    refetchOnWindowFocus: false,
  });

export const useWorkspaceTasks = (params?: TaskQueryParams, enabled = true) =>
  useQuery({
    queryKey: ['workspace-tasks', params ?? {}],
    queryFn: ({ signal }) => getTasks(params, signal),
    enabled,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    retry: 1,
    refetchOnWindowFocus: false,
  });

export const useWorkspaceTaskCounts = (enabled = true) =>
  useQuery({
    queryKey: ['workspace-task-counts'],
    queryFn: ({ signal }) => getTaskCounts(signal),
    enabled,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

export const useWorkspaceTaskMeta = (enabled = true) =>
  useQuery({
    queryKey: ['workspace-task-meta'],
    queryFn: ({ signal }) => getTaskMeta(signal),
    enabled,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

export const prefetchWorkspaceTasks = (qc: QueryClient, params: TaskQueryParams) =>
  qc.prefetchQuery({
    queryKey: ['workspace-tasks', params],
    queryFn: ({ signal }) => getTasks(params, signal),
    staleTime: 30_000,
  });

export const useCustomGoalSources = (enabled = true) =>
  useQuery({
    queryKey: ['custom-goal-sources'],
    queryFn: ({ signal }) => getCustomGoalSources(signal),
    enabled,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

function invalidateAllRelated(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['workspace-goals'] });
  qc.invalidateQueries({ queryKey: ['custom-goal-sources'] });
  qc.invalidateQueries({ queryKey: ['workspace-tasks'] });
  qc.invalidateQueries({ queryKey: ['workspace-task-counts'] });
  qc.invalidateQueries({ queryKey: ['workspace-task-meta'] });
  qc.invalidateQueries({ queryKey: ['plans'] });
  qc.invalidateQueries({ queryKey: ['plan'] });
  qc.invalidateQueries({ queryKey: ['plan-sheet'] });
  qc.invalidateQueries({ queryKey: ['orgOverview'] });
  qc.invalidateQueries({ queryKey: ['org-overview'] });
  qc.invalidateQueries({ queryKey: ['tool-runs'] });
  qc.invalidateQueries({ queryKey: ['orgMembers'] });
}

function computeOptimisticTaskPatch(
  t: UnifiedTaskItem,
  payload: Parameters<typeof updateTask>[1]
): UnifiedTaskItem {
  let nextProgress = t.progress;
  if (payload.status === 'completed') {
    nextProgress = 100;
  } else if (payload.progress !== undefined) {
    nextProgress = Math.min(100, Math.max(0, Math.round(Number(payload.progress) || 0)));
  } else if (payload.status === 'not_started' && t.progress === 100) {
    nextProgress = 0;
  }

  const effectiveDueDate = payload.dueDate !== undefined ? payload.dueDate : t.dueDate;
  const dueTs = effectiveDueDate ? new Date(effectiveDueDate).getTime() : NaN;
  const isPastDue = !Number.isNaN(dueTs) && dueTs < Date.now();

  let nextStatus: UnifiedTaskItem['status'] = t.status;
  if (nextProgress >= 100 || payload.status === 'completed') {
    nextStatus = 'completed';
    nextProgress = 100;
  } else if (payload.status === 'overdue' || isPastDue) {
    nextStatus = 'overdue';
  } else if (payload.status === 'not_started') {
    nextStatus = 'not_started';
  } else if (payload.status === 'in_progress' || nextProgress > 0) {
    nextStatus = 'in_progress';
  } else {
    nextStatus = 'not_started';
  }

  return {
    ...t,
    ...(payload.linkType === 'standalone'
      ? { goalId: null, goalTitle: null, isStandalone: true, planId: null, planName: null, weight: null }
      : payload.goalId
        ? { goalId: payload.goalId }
        : {}),
    ...(payload.title !== undefined ? { title: payload.title } : {}),
    ...(payload.description !== undefined ? { description: payload.description } : {}),
    ...(payload.assigneeMemberId !== undefined ? { assigneeMemberId: payload.assigneeMemberId } : {}),
    ...(payload.assigneeName !== undefined ? { assigneeName: payload.assigneeName } : {}),
    ...(payload.followerMemberId !== undefined ? { followerMemberId: payload.followerMemberId } : {}),
    ...(payload.followerName !== undefined ? { followerName: payload.followerName } : {}),
    ...(payload.dueDate !== undefined ? { dueDate: payload.dueDate } : {}),
    ...(payload.importance !== undefined ? { importance: payload.importance } : {}),
    ...(payload.weight !== undefined && payload.linkType !== 'standalone'
      ? { weight: payload.weight }
      : {}),
    ...(payload.cost !== undefined ? { cost: payload.cost } : {}),
    progress: nextProgress,
    status: nextStatus,
  };
}

export const useCreateWorkspaceGoal = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateGoalPayload) => createGoal(payload),
    onSuccess: () => invalidateAllRelated(qc),
  });
};

export const useUpdateWorkspaceGoal = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<CreateGoalPayload> & { status?: string } }) =>
      updateGoal(id, payload),
    onSuccess: () => invalidateAllRelated(qc),
  });
};

export const useDeleteWorkspaceGoal = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteGoal(id),
    onSuccess: () => invalidateAllRelated(qc),
  });
};

export const useCreateWorkspaceTask = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateTaskPayload) => createTask(payload),
    onSuccess: () => invalidateAllRelated(qc),
  });
};

export const useUpdateWorkspaceTask = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof updateTask>[1] }) =>
      updateTask(id, payload),
    onMutate: async ({ id, payload }) => {
      await Promise.all([
        qc.cancelQueries({ queryKey: ['workspace-tasks'] }),
        qc.cancelQueries({ queryKey: ['workspace-task-counts'] }),
      ]);

      const previousTaskQueries = qc.getQueriesData<TasksListResponse>({
        queryKey: ['workspace-tasks'],
      });
      const previousCounts = qc.getQueryData<TaskCountsResponse>(['workspace-task-counts']);

      let prevStatus: UnifiedTaskItem['status'] | null = null;
      let nextStatus: UnifiedTaskItem['status'] | null = null;

      qc.setQueriesData<TasksListResponse>({ queryKey: ['workspace-tasks'] }, (old) => {
        if (!old || !Array.isArray(old.tasks)) return old;
        let changed = false;
        const nextTasks = old.tasks.map((t) => {
          if (t.id !== id) return t;
          changed = true;
          prevStatus = t.status;
          const updated = computeOptimisticTaskPatch(t, payload);
          nextStatus = updated.status;
          return updated;
        });
        if (!changed) return old;
        return { ...old, tasks: nextTasks };
      });

      if (previousCounts && prevStatus && nextStatus && prevStatus !== nextStatus) {
        const statusToCountKey: Record<UnifiedTaskItem['status'], keyof TaskCountsResponse> = {
          completed: 'completed',
          overdue: 'overdue',
          in_progress: 'inProgress',
          not_started: 'notStarted',
        };
        const fromKey = statusToCountKey[prevStatus];
        const toKey = statusToCountKey[nextStatus];
        qc.setQueryData<TaskCountsResponse>(['workspace-task-counts'], {
          ...previousCounts,
          [fromKey]: Math.max(0, (previousCounts[fromKey] ?? 0) - 1),
          [toKey]: (previousCounts[toKey] ?? 0) + 1,
        });
      }

      return { previousTaskQueries, previousCounts };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previousTaskQueries) {
        ctx.previousTaskQueries.forEach(([key, data]) => {
          qc.setQueryData(key, data);
        });
      }
      if (ctx?.previousCounts) {
        qc.setQueryData(['workspace-task-counts'], ctx.previousCounts);
      }
    },
    onSettled: () => invalidateAllRelated(qc),
  });
};

export const useDeleteWorkspaceTask = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTask(id),
    onSuccess: () => invalidateAllRelated(qc),
  });
};
