import { Router } from "express";
import * as tasksController from "../controllers/tasksController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireWorkspace } from "../middleware/workspaceMiddleware";
import { attachActor } from "../middleware/actorMiddleware";

const router = Router();

router.use(authMiddleware);
router.use(requireWorkspace);
router.use(attachActor);

router.get("/counts", tasksController.getTaskCounts);
router.get("/meta", tasksController.getTaskMeta);
router.get("/export", tasksController.exportTasks);
router.get("/:id", tasksController.getTaskById);
router.get("/", tasksController.listTasks);
router.post("/", tasksController.createTask);
router.patch("/:id", tasksController.updateTask);
router.put("/:id", tasksController.updateTask);
router.delete("/:id", tasksController.deleteTask);

export default router;
