// Ahmad Alamin - 230404933 (UC-02 & UC-03 Ise Giris/Cikis ve Konum Rotalari)
// Mohamad BIRAHJAKLI - 230404939 (Devam Duzeltme Talebi Rotalari)
import { Router } from "express";
import {
  checkIn,
  checkOut,
  createCorrectionRequest,
  getMyAttendance,
  getMyCorrectionRequests,
} from "../controllers/attendanceController";
import { authMiddleware } from "../middlewares/authMiddleware";

const router = Router();

router.use(authMiddleware);
router.post("/check-in", checkIn);
router.post("/check-out", checkOut);
router.get("/my", getMyAttendance);
router.post("/corrections", createCorrectionRequest);
router.get("/corrections/my", getMyCorrectionRequests);

export default router;
