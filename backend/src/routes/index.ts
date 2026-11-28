// Youssef AYOUBI - 230404906 (Ana API Yonlendirici)
import { Router } from "express";
import authRoutes from "./authRoutes";
import attendanceRoutes from "./attendanceRoutes";
import leaveRoutes from "./leaveRoutes";
import taskRoutes from "./taskRoutes";
import adminFinanceRoutes from "./adminFinanceRoutes";

const router = Router();

router.get("/health", (_req, res) => {
  res.json({ success: true, message: "Sirket Ici Devam ve Gorev Yonetimi API calisiyor." });
});

router.use("/auth", authRoutes);
router.use("/attendance", attendanceRoutes);
router.use("/leaves", leaveRoutes);
router.use("/tasks", taskRoutes);
router.use("/admin-finance", adminFinanceRoutes);

export default router;
