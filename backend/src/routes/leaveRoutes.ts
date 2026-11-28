// Adnan Dervis - 230404935 (UC-04 & UC-05 Izin Yonetimi Rotalari)
import { Router } from "express";
import { cancelLeave, createLeave, evaluateLeave, getMyLeaves, getPendingLeaves } from "../controllers/leaveController";
import { Rol } from "../domain/enums";
import { authMiddleware, rolGerekli } from "../middlewares/authMiddleware";

const router = Router();

router.use(authMiddleware);
router.post("/", createLeave);
router.get("/my", getMyLeaves);
router.get(
  "/pending",
  rolGerekli([Rol.DEPARTMAN_YONETICISI, Rol.SISTEM_YONETICISI], "Departman/sirket izin listesi goruntuleme"),
  getPendingLeaves
);
router.patch(
  "/:id/evaluate",
  rolGerekli([Rol.DEPARTMAN_YONETICISI, Rol.SISTEM_YONETICISI], "Izin talebi degerlendirme"),
  evaluateLeave
);
router.patch("/:id/cancel", cancelLeave);

export default router;
