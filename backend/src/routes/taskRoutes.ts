// Youssef AYOUBI - 230404906 (UC-06 & UC-07 Gorev Yonetimi Rotalari)
// Ahmad Alamin - 230404933 (UC-08 Gorev Inceleme Rotalari)
import { Router } from "express";
import {
  assignTask,
  createTask,
  getTaskHistory,
  getTasks,
  reviewTask,
  updateTaskStatus,
} from "../controllers/taskController";
import { Rol } from "../domain/enums";
import { authMiddleware, rolGerekli } from "../middlewares/authMiddleware";

const router = Router();

router.use(authMiddleware);
router.get("/", getTasks);
router.post("/", createTask);
router.patch(
  "/:id/assign",
  rolGerekli([Rol.DEPARTMAN_YONETICISI, Rol.SISTEM_YONETICISI], "Gorev atama"),
  assignTask
);
router.patch("/:id/status", updateTaskStatus);
router.patch("/:id/review", reviewTask);
router.get("/:id/history", getTaskHistory);

export default router;
