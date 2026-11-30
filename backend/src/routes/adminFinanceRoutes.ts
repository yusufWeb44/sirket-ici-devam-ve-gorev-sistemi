// Mohamad BIRAHJAKLI - 230404939 (UC-09 Mali Ozet & Duzeltme Rotalari)
// Youssef AYOUBI - 230404906 (UC-10 Kullanici & Departman Rotalari)
// Ahmad Alamin - 230404933 (UC-10 Sistem Ayarlari & Devamsizlik Rotalari)
import { Router } from "express";
import {
  approveEarlyCheckIn,
  createAndLockFinancialSummary,
  createDepartment,
  createUser,
  evaluateCorrectionRequest,
  getAllCorrectionRequests,
  getAttendanceReport,
  getAuditLogs,
  getDashboardOverview,
  getDepartments,
  getEarlyCheckIns,
  getFinancialSummaries,
  getSettings,
  getUsers,
  markAbsentForDate,
  resetUserPassword,
  updateSettings,
  updateUserRole,
  updateUserStatus,
} from "../controllers/adminFinanceController";
import { Rol } from "../domain/enums";
import { authMiddleware, rolGerekli } from "../middlewares/authMiddleware";

const router = Router();

router.use(authMiddleware);

router.get("/overview", getDashboardOverview);
router.get("/reports/attendance", getAttendanceReport);
router.get("/financial-summaries", getFinancialSummaries);
router.post(
  "/financial-summaries/lock",
  rolGerekli([Rol.IK_HESAP_SORUMLUSU], "Aylik mali ozet olusturma ve kilitleme"),
  createAndLockFinancialSummary
);

router.get(
  "/corrections",
  rolGerekli([Rol.SISTEM_YONETICISI], "Devam duzeltme taleplerini listeleme"),
  getAllCorrectionRequests
);
router.patch(
  "/corrections/:id/evaluate",
  rolGerekli([Rol.SISTEM_YONETICISI], "Devam duzeltme talebini karara baglama"),
  evaluateCorrectionRequest
);

router.get(
  "/early-checkins",
  rolGerekli([Rol.SISTEM_YONETICISI], "Erken giris aday puanlarini listeleme"),
  getEarlyCheckIns
);
router.patch(
  "/early-checkins/:id",
  rolGerekli([Rol.SISTEM_YONETICISI], "Erken giris yesil puan onayi"),
  approveEarlyCheckIn
);

router.post(
  "/attendance/mark-absent",
  rolGerekli([Rol.SISTEM_YONETICISI], "Gun sonu devamsiz isaretleme"),
  markAbsentForDate
);

router.get(
  "/users",
  rolGerekli(
    [Rol.SISTEM_YONETICISI, Rol.IK_HESAP_SORUMLUSU, Rol.DEPARTMAN_YONETICISI],
    "Kullanici listesini goruntuleme"
  ),
  getUsers
);
router.post(
  "/users",
  rolGerekli([Rol.SISTEM_YONETICISI], "Yeni kullanici hesabi olusturma"),
  createUser
);
router.patch(
  "/users/:id/status",
  rolGerekli([Rol.SISTEM_YONETICISI], "Kullanici aktiflik durumunu degistirme"),
  updateUserStatus
);
router.patch(
  "/users/:id/role",
  rolGerekli([Rol.SISTEM_YONETICISI], "Kullanici rol atamasi"),
  updateUserRole
);
router.put(
  "/users/:id/password",
  rolGerekli([Rol.SISTEM_YONETICISI], "Kullanici sifresi sifirlama"),
  resetUserPassword
);

router.get("/departments", getDepartments);
router.post(
  "/departments",
  rolGerekli([Rol.SISTEM_YONETICISI], "Departman olusturma"),
  createDepartment
);

router.get("/settings", getSettings);
router.put(
  "/settings",
  rolGerekli([Rol.SISTEM_YONETICISI], "Sistem ayarlarini guncelleme"),
  updateSettings
);

router.get(
  "/audit-logs",
  rolGerekli([Rol.SISTEM_YONETICISI, Rol.IK_HESAP_SORUMLUSU], "Denetim izi loglarini goruntuleme"),
  getAuditLogs
);

export default router;
