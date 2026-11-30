// Ahmad Alamin - 230404933 (UC-01 Kimlik Dogrulama Rotalari)
import { Router } from "express";
import {
  getProfile,
  login,
  markNotificationRead,
  requestPasswordReset,
  updatePassword,
} from "../controllers/authController";
import { authMiddleware } from "../middlewares/authMiddleware";

const router = Router();

router.post("/login", login);
router.post("/forgot-password-request", requestPasswordReset);
router.get("/me", authMiddleware, getProfile);
router.put("/password", authMiddleware, updatePassword);
router.patch("/notifications/:id/read", authMiddleware, markNotificationRead);

export default router;
