import { Router } from "express";
import * as goalsController from "../controllers/goalsController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireWorkspace } from "../middleware/workspaceMiddleware";
import { attachActor } from "../middleware/actorMiddleware";

const router = Router();

router.use(authMiddleware);
router.use(requireWorkspace);
router.use(attachActor);

router.get("/", goalsController.listGoals);
router.get("/custom-sources", goalsController.listCustomSources);
router.get("/export", goalsController.exportGoals);
router.post("/", goalsController.createGoal);
router.patch("/:id", goalsController.updateGoal);
router.put("/:id", goalsController.updateGoal);
router.delete("/:id", goalsController.deleteGoal);

export default router;
