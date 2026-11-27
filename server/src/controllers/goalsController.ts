import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import * as goalsTasksService from "../services/goalsTasksService";

const readGoalFilters = (req: Request): goalsTasksService.GoalQueryFilters => ({
  q: (req.query.q as string) || (req.query.search as string) || undefined,
  source: (req.query.source as string) || undefined,
  tool: (req.query.tool as string) || (req.query.type as string) || undefined,
  planId: (req.query.planId as string) || undefined,
  departmentId: (req.query.departmentId as string) || (req.query.department as string) || undefined,
  status: (req.query.status as string) || undefined,
  start: (req.query.start as string) || undefined,
  end: (req.query.end as string) || undefined,
  sortBy: (req.query.sortBy as string) || undefined,
  sortOrder: req.query.sortOrder === "desc" ? "desc" : "asc",
  page: req.query.page ? Number(req.query.page) : undefined,
  limit: req.query.limit ? Number(req.query.limit) : undefined,
});

export const listGoals = asyncHandler(async (req: Request, res: Response) => {
  const t0 = performance.now();
  const includeMeta = req.query.includeMeta !== "0" && req.query.includeMeta !== "false";
  const result = await goalsTasksService.listWorkspaceGoals(req.actor!, {
    ...readGoalFilters(req),
    includeMeta,
  });
  const totalMs = Math.round((performance.now() - t0) * 10) / 10;
  const timing = (result as any)._timing;
  res.setHeader("Server-Timing", `db;dur=${timing?.dbMs ?? totalMs}, total;dur=${totalMs}`);
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const { _timing: _ignored, ...cleanData } = result as any;
  res.status(200).json({ success: true, data: cleanData });
});

export const exportGoals = asyncHandler(async (req: Request, res: Response) => {
  const { buffer, filename } = await goalsTasksService.buildGoalsExcel(req.actor!, readGoalFilters(req));
  const asciiFallback = filename.replace(/[^\x20-\x7E]/g, "_") || "goals.xlsx";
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

export const listCustomSources = asyncHandler(async (req: Request, res: Response) => {
  const sources = await goalsTasksService.listCustomGoalSources(req.actor!);
  res.status(200).json({ success: true, data: sources });
});

export const createGoal = asyncHandler(async (req: Request, res: Response) => {
  const data = await goalsTasksService.createWorkspaceGoal(req.actor!, req.body);
  res.status(201).json({ success: true, message: "تم إضافة الهدف بنجاح.", data });
});

export const updateGoal = asyncHandler(async (req: Request, res: Response) => {
  const data = await goalsTasksService.updateWorkspaceGoal(
    req.actor!,
    req.params.id as string,
    req.body
  );
  res.status(200).json({ success: true, message: "تم تحديث الهدف بنجاح.", data });
});

export const deleteGoal = asyncHandler(async (req: Request, res: Response) => {
  const result = await goalsTasksService.deleteWorkspaceGoal(req.actor!, req.params.id as string);
  res.status(200).json({ success: true, ...result });
});
