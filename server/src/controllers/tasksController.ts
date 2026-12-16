import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import * as goalsTasksService from "../services/goalsTasksService";

const readTaskFilters = (req: Request): goalsTasksService.TaskQueryFilters & { includeMeta?: boolean; includeCounts?: boolean } => ({
  q: (req.query.q as string) || (req.query.search as string) || undefined,
  tab:
    req.query.tab === "mine" || req.query.tab === "overdue"
      ? req.query.tab
      : "all",
  assignee: (req.query.assignee as string) || undefined,
  status: (req.query.status as string) || undefined,
  importance: (req.query.importance as string) || (req.query.priority as string) || undefined,
  planId: (req.query.planId as string) || undefined,
  goalId: (req.query.goalId as string) || undefined,
  linkType:
    req.query.linkType === "standalone" || req.query.linkType === "goal"
      ? (req.query.linkType as "standalone" | "goal")
      : undefined,
  source: (req.query.source as string) || undefined,
  tool: (req.query.tool as string) || (req.query.type as string) || undefined,
  departmentId: (req.query.departmentId as string) || (req.query.department as string) || undefined,
  start: (req.query.start as string) || undefined,
  end: (req.query.end as string) || undefined,
  sortBy: (req.query.sortBy as string) || undefined,
  sortOrder: req.query.sortOrder === "asc" ? "asc" : "desc",
  page: req.query.page ? Number(req.query.page) : 1,
  limit: req.query.limit ? Number(req.query.limit) : 30,
  includeMeta: req.query.includeMeta === "1" || req.query.includeMeta === "true",
  includeCounts: req.query.includeCounts === "1" || req.query.includeCounts === "true",
});

export const getTaskCounts = asyncHandler(async (req: Request, res: Response) => {
  const t0 = performance.now();
  const { counts, dbMs } = await goalsTasksService.getWorkspaceTaskCounts(req.actor!);
  const totalMs = Math.round((performance.now() - t0) * 10) / 10;
  res.setHeader("Server-Timing", `db;dur=${dbMs}, total;dur=${totalMs}`);
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.status(200).json({ success: true, data: counts });
});

export const getTaskMeta = asyncHandler(async (req: Request, res: Response) => {
  const t0 = performance.now();
  const { meta, dbMs } = await goalsTasksService.getWorkspaceTaskFilterMeta(req.actor!);
  const totalMs = Math.round((performance.now() - t0) * 10) / 10;
  res.setHeader("Server-Timing", `db;dur=${dbMs}, total;dur=${totalMs}`);
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.status(200).json({ success: true, data: meta });
});

export const listTasks = asyncHandler(async (req: Request, res: Response) => {
  const t0 = performance.now();
  const result = await goalsTasksService.listWorkspaceTasks(req.actor!, readTaskFilters(req));
  const totalMs = Math.round((performance.now() - t0) * 10) / 10;
  const timing = (result as any)._timing;
  res.setHeader(
    "Server-Timing",
    `db;dur=${timing?.dbMs ?? totalMs}, total;dur=${totalMs}`
  );
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const { _timing: _ignored, ...cleanData } = result as any;
  res.status(200).json({ success: true, data: cleanData });
});

export const exportTasks = asyncHandler(async (req: Request, res: Response) => {
  const { buffer, filename } = await goalsTasksService.buildTasksExcel(req.actor!, readTaskFilters(req));
  const asciiFallback = filename.replace(/[^\x20-\x7E]/g, "_") || "tasks.xlsx";
  const encoded = encodeURIComponent(filename);
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`
  );
  res.status(200).send(buffer);
});

export const getTaskById = asyncHandler(async (req: Request, res: Response) => {
  const data = await goalsTasksService.getWorkspaceTaskById(req.actor!, req.params.id as string);
  res.status(200).json({ success: true, data });
});

export const createTask = asyncHandler(async (req: Request, res: Response) => {
  const data = await goalsTasksService.createWorkspaceTasks(req.actor!, req.body);
  res.status(201).json({
    success: true,
    message:
      data.createdCount > 1
        ? `تم إنشاء وإسناد ${data.createdCount} مهام بنجاح.`
        : "تم إضافة المهمة وإسنادها بنجاح.",
    data,
  });
});

export const updateTask = asyncHandler(async (req: Request, res: Response) => {
  const data = await goalsTasksService.updateWorkspaceTask(
    req.actor!,
    req.params.id as string,
    req.body
  );
  res.status(200).json({ success: true, message: "تم تحديث المهمة بنجاح.", data });
});

export const deleteTask = asyncHandler(async (req: Request, res: Response) => {
  const result = await goalsTasksService.deleteWorkspaceTask(req.actor!, req.params.id as string);
  res.status(200).json({ success: true, ...result });
});
