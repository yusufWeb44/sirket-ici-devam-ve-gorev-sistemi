"use client";
// Mohamad BIRAHJAKLI - 230404939 (UC-09 Rapor & Mali Ozet Kilitleme, Duzeltme Karari, Audit Log - IK-07, IK-13, IK-14)
// Youssef AYOUBI - 230404906 (UC-10 Kullanici, Rol ve Departman Yonetimi - IK-01, IK-02)
// Ahmad Alamin - 230404933 (UC-10 Sistem Ayarlari ve Devamsiz Isaretleme - IK-03, IK-06, IK-13)
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Calculator,
  FileText,
  History,
  KeyRound,
  Lock,
  MapPin,
  Search,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { AlertBanner } from "@/components/common/AlertBanner";
import { LatinDateTimeInput, LatinNumberInput } from "@/components/common/LatinInput";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, resetUserPassword, toAlertError } from "@/services/api";
import {
  AlertState,
  AylikMaliOzet,
  Departman,
  DevamDuzeltmeTalebi,
  DevamKaydi,
  IslemGecmisiLog,
  Kullanici,
  Rol,
  SistemAyarlari,
  TalepDurumu,
} from "@/types/domain";

type TabKey = "reports" | "finance" | "corrections" | "users" | "settings" | "logs";

interface PendingResetRequest {
  kullaniciId: number;
  username: string;
  fullName: string;
  timestamp: string;
  contact: string | null;
}

function parseResetRequestMessage(text: string): { username: string | null; contact: string | null } {
  const userMatch = text.match(/^@([^\s(]+)/);
  const contactMarker = "İletişim:";
  const contactIdx = text.indexOf(contactMarker);
  return {
    username: userMatch ? userMatch[1] : null,
    contact: contactIdx !== -1 ? text.slice(contactIdx + contactMarker.length).trim() : null,
  };
}

function getScoreReasonLabel(record: DevamKaydi): string {
  const durumStr = String(record.durum);
  if (durumStr === "ASIRI_GEC") {
    return "Aşırı Geç (>= 120 dk gecikme — puan verilmez)";
  }
  if (record.kesinlesenYesilPuan > 0) {
    return "Onaylı erken giriş / düzenli mesai yeşil puanı";
  }
  if (record.adayYesilPuan > 0) {
    return "Aday yeşil puan (erken giriş onayı bekleniyor)";
  }
  if (record.kirmiziPuan > 0 || durumStr === "GEC") {
    return "Mesai başlangıcı sonrası geç giriş kırmızı puanı";
  }
  if (durumStr === "DEVAMSIZ") {
    return "İzinsiz/kayıtsız çalışma günü devamsızlık kaydı";
  }
  return "Standart mesai kaydı";
}

export default function AdminFinancePage() {
  const { user, bildirimler, refreshNotifications, refreshProfile, markNotificationRead } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>("reports");
  const [alert, setAlert] = useState<AlertState | null>(null);

  // Rapor filtreleri
  const [baslangic, setBaslangic] = useState("");
  const [bitis, setBitis] = useState("");
  const [filterDeptId, setFilterDeptId] = useState("");
  const [reportRecords, setReportRecords] = useState<DevamKaydi[]>([]);
  const [emptyReportMessage, setEmptyReportMessage] = useState<string | null>(null);

  // Mali ozet verileri
  const [ozetler, setOzetler] = useState<AylikMaliOzet[]>([]);
  const [onizleme, setOnizleme] = useState<AylikMaliOzet | null>(null);
  const [finCalisanId, setFinCalisanId] = useState("");
  const [finYil, setFinYil] = useState("2026");
  const [finAy, setFinAy] = useState("11");

  // Admin verileri
  const [users, setUsers] = useState<Kullanici[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [departmanlar, setDepartmanlar] = useState<Departman[]>([]);
  const [corrections, setCorrections] = useState<DevamDuzeltmeTalebi[]>([]);
  const [selectedCorrectionId, setSelectedCorrectionId] = useState<number | null>(null);
  const [earlyCheckIns, setEarlyCheckIns] = useState<DevamKaydi[]>([]);
  const [settings, setSettings] = useState<SistemAyarlari | null>(null);
  const [auditLogs, setAuditLogs] = useState<IslemGecmisiLog[]>([]);
  const [absentDate, setAbsentDate] = useState("2026-11-27");

  // Duzeltme karar modali & master-detail karar durumu
  const [corrModal, setCorrModal] = useState<DevamDuzeltmeTalebi | null>(null);
  const [corrOnay, setCorrOnay] = useState(true);
  const [corrGerekce, setCorrGerekce] = useState("");
  const [corrGirisSaat, setCorrGirisSaat] = useState("09:00");
  const [corrCikisSaat, setCorrCikisSaat] = useState("17:00");

  // Yeni kullanici & departman formu
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("123456");
  const [newAd, setNewAd] = useState("");
  const [newSoyad, setNewSoyad] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRol, setNewRol] = useState<Rol>(Rol.CALISAN);
  const [newDeptId, setNewDeptId] = useState("");
  const [newDeptName, setNewDeptName] = useState("");
  const [resetTargetUserId, setResetTargetUserId] = useState<number | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [pendingScrollToReset, setPendingScrollToReset] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const rowRefs = useRef<Record<number, HTMLTableRowElement | null>>({});
  const resetInputRef = useRef<HTMLInputElement | null>(null);

  const isAdmin = user?.rol === Rol.SISTEM_YONETICISI;
  const isIK = user?.rol === Rol.IK_HESAP_SORUMLUSU;
  const isManager = user?.rol === Rol.DEPARTMAN_YONETICISI;

  const loadReports = useCallback(async () => {
    const params = new URLSearchParams();
    if (baslangic) params.set("baslangic", baslangic);
    if (bitis) params.set("bitis", bitis);
    if (filterDeptId) params.set("departmanId", filterDeptId);
    const res = await apiRequest<{
      success: boolean;
      kayitlar: DevamKaydi[];
      emptyMessage: string | null;
    }>(`/admin-finance/reports/attendance?${params.toString()}`);
    setReportRecords(res.kayitlar);
    setEmptyReportMessage(res.emptyMessage);
  }, [baslangic, bitis, filterDeptId]);

  const loadFinance = useCallback(
    async (targetCalisanId?: string) => {
      const cid = targetCalisanId ?? finCalisanId;
      const params = new URLSearchParams();
      if (cid) {
        params.set("calisanId", cid);
        params.set("yil", finYil);
        params.set("ay", finAy);
      }
      const res = await apiRequest<{
        success: boolean;
        ozetler: AylikMaliOzet[];
        onizleme: AylikMaliOzet | null;
      }>(`/admin-finance/financial-summaries?${params.toString()}`);
      setOzetler(res.ozetler);
      setOnizleme(res.onizleme);
    },
    [finAy, finCalisanId, finYil]
  );

  const loadAll = useCallback(async () => {
    if (!user) return;
    try {
      const deptRes = await apiRequest<{ success: boolean; departmanlar: Departman[] }>("/admin-finance/departments");
      setDepartmanlar(deptRes.departmanlar);
      if (deptRes.departmanlar.length > 0) {
        setNewDeptId((prev) => prev || String(deptRes.departmanlar[0].departmanId));
      }

      await loadReports();

      let activeCalisanId = finCalisanId;
      if (isAdmin || isIK || isManager) {
        const usersRes = await apiRequest<{ success: boolean; users: Kullanici[] }>("/admin-finance/users");
        setUsers(usersRes.users);
        const defaultTarget = usersRes.users.find((u) => u.rol === Rol.CALISAN) ?? usersRes.users[0];
        if (!activeCalisanId && defaultTarget) {
          activeCalisanId = String(defaultTarget.kullaniciId);
          setFinCalisanId(activeCalisanId);
        }
      } else {
        activeCalisanId = String(user.kullaniciId);
        setFinCalisanId((prev) => prev || activeCalisanId);
      }

      await loadFinance(activeCalisanId);

      if (isAdmin) {
        const [corrRes, earlyRes, setRes, logRes] = await Promise.all([
          apiRequest<{ success: boolean; talepler: DevamDuzeltmeTalebi[] }>("/admin-finance/corrections"),
          apiRequest<{ success: boolean; kayitlar: DevamKaydi[] }>("/admin-finance/early-checkins"),
          apiRequest<{ success: boolean; ayarlar: SistemAyarlari }>("/admin-finance/settings"),
          apiRequest<{ success: boolean; loglar: IslemGecmisiLog[] }>("/admin-finance/audit-logs"),
        ]);
        setCorrections(corrRes.talepler);
        setSelectedCorrectionId((prev) => prev ?? corrRes.talepler[0]?.talepId ?? null);
        setEarlyCheckIns(earlyRes.kayitlar);
        setSettings(setRes.ayarlar);
        setAuditLogs(logRes.loglar);
      } else if (isIK) {
        const logRes = await apiRequest<{ success: boolean; loglar: IslemGecmisiLog[] }>("/admin-finance/audit-logs");
        setAuditLogs(logRes.loglar);
      }
    } catch (err) {
      setAlert(toAlertError(err));
    }
  }, [finCalisanId, isAdmin, isIK, isManager, loadFinance, loadReports, user]);

  const loadAuditLogs = useCallback(async () => {
    if (!isAdmin && !isIK) return;
    const logRes = await apiRequest<{ success: boolean; loglar: IslemGecmisiLog[] }>("/admin-finance/audit-logs");
    setAuditLogs(logRes.loglar);
  }, [isAdmin, isIK]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (activeTab === "users" && isAdmin) {
      void refreshNotifications();
      void loadAuditLogs().catch(() => {});
    }
  }, [activeTab, isAdmin, loadAuditLogs, refreshNotifications]);

  const unreadResetNotifCount = useMemo(
    () => bildirimler.filter((b) => !b.okunduMu && b.baslik === "Şifre Sıfırlama Talebi").length,
    [bildirimler]
  );

  useEffect(() => {
    if (isAdmin && unreadResetNotifCount > 0) {
      void loadAuditLogs().catch(() => {});
    }
  }, [isAdmin, loadAuditLogs, unreadResetNotifCount]);

  useEffect(() => {
    if (resetTargetUserId === null || activeTab !== "users") return;
    if (pendingScrollToReset) {
      rowRefs.current[resetTargetUserId]?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    const rafId = requestAnimationFrame(() => {
      resetInputRef.current?.focus({ preventScroll: true });
      if (pendingScrollToReset) {
        setPendingScrollToReset(false);
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [pendingScrollToReset, resetTargetUserId, activeTab]);

  const pendingResetRequests = useMemo<PendingResetRequest[]>(() => {
    if (!isAdmin) return [];

    const userById = new Map<number, Kullanici>();
    const userByUsername = new Map<string, Kullanici>();
    for (const u of users) {
      userById.set(u.kullaniciId, u);
      userByUsername.set(u.kullaniciAdi.toLowerCase(), u);
    }

    const lastResetAtByUserId = new Map<number, number>();
    for (const log of auditLogs) {
      if (log.islemTuru === "SIFRE_SIFIRLAMA") {
        const ts = new Date(log.islemZamani).getTime();
        const prev = lastResetAtByUserId.get(log.hedefKayitId) ?? 0;
        if (ts > prev) lastResetAtByUserId.set(log.hedefKayitId, ts);
      }
    }

    const requestsByUserId = new Map<number, PendingResetRequest>();
    const upsertRequest = (
      targetId: number,
      messageText: string,
      timestamp: string,
      fallbackFullName = ""
    ) => {
      const parsed = parseResetRequestMessage(messageText);
      const matchedUser =
        userById.get(targetId) ??
        (parsed.username ? userByUsername.get(parsed.username.toLowerCase()) : undefined);
      const resolvedId = matchedUser?.kullaniciId ?? targetId;
      if (!resolvedId) return;

      const nextTs = new Date(timestamp).getTime();
      const existing = requestsByUserId.get(resolvedId);
      if (existing && new Date(existing.timestamp).getTime() >= nextTs) {
        return;
      }

      requestsByUserId.set(resolvedId, {
        kullaniciId: resolvedId,
        username: matchedUser?.kullaniciAdi ?? parsed.username ?? `kullanici_${resolvedId}`,
        fullName: matchedUser ? `${matchedUser.ad} ${matchedUser.soyad}` : fallbackFullName,
        timestamp,
        contact: parsed.contact,
      });
    };

    for (const b of bildirimler) {
      if (!b.okunduMu && b.baslik === "Şifre Sıfırlama Talebi") {
        upsertRequest(b.ilgiliKayitId, b.mesaj, b.olusturmaZamani);
      }
    }

    for (const log of auditLogs) {
      if (log.islemTuru !== "SIFRE_SIFIRLAMA_TALEBI") continue;
      const reqTs = new Date(log.islemZamani).getTime();
      const resetTs = lastResetAtByUserId.get(log.hedefKayitId) ?? 0;
      if (reqTs > resetTs) {
        const fallbackName = log.islemYapan ? `${log.islemYapan.ad} ${log.islemYapan.soyad}` : "";
        upsertRequest(log.hedefKayitId, log.gerekce, log.islemZamani, fallbackName);
      }
    }

    return Array.from(requestsByUserId.values()).sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [auditLogs, bildirimler, isAdmin, users]);

  const reportSummary = useMemo(() => {
    let toplamYesil = 0;
    let toplamKirmizi = 0;
    let asiriGecSayisi = 0;
    for (const r of reportRecords) {
      toplamYesil += r.kesinlesenYesilPuan || 0;
      toplamKirmizi += r.kirmiziPuan || 0;
      if (String(r.durum) === "ASIRI_GEC") asiriGecSayisi += 1;
    }
    return {
      kayitSayisi: reportRecords.length,
      toplamYesil,
      toplamKirmizi,
      asiriGecSayisi,
    };
  }, [reportRecords]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      const matchesRole = !userRoleFilter || u.rol === userRoleFilter;
      const matchesQuery =
        !q ||
        `${u.ad} ${u.soyad}`.toLowerCase().includes(q) ||
        u.kullaniciAdi.toLowerCase().includes(q) ||
        (u.departman?.departmanAdi ?? "").toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });
  }, [userRoleFilter, userSearch, users]);

  const selectedCorrection = useMemo(
    () => corrections.find((c) => c.talepId === selectedCorrectionId) ?? corrections[0] ?? null,
    [corrections, selectedCorrectionId]
  );

  // İK-14: Aylık mali özet yalnızca İK ve Hesap Sorumlusu tarafından kilitlenir ve sonradan değiştirilemez.
  const handleLockFinance = async () => {
    if (busyAction === "lock-fin") return;
    setAlert(null);
    setBusyAction("lock-fin");
    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/admin-finance/financial-summaries/lock", {
        method: "POST",
        body: JSON.stringify({
          calisanId: Number(finCalisanId),
          yil: Number(finYil),
          ay: Number(finAy),
        }),
      });
      setAlert({ type: "success", rule: "IK-14", message: res.message });
      await Promise.all([loadAll(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyAction(null);
    }
  };

  // İK-07: Devam düzeltme kararı zorunlu gerekçe ile kaydedilir ve denetim izine işlenir.
  const handleEvaluateCorrection = async () => {
    if (!corrModal || busyAction === "corr-eval") return;
    setAlert(null);
    setBusyAction("corr-eval");
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(
        `/admin-finance/corrections/${corrModal.talepId}/evaluate`,
        {
          method: "PATCH",
          body: JSON.stringify({
            onay: corrOnay,
            kararGerekcesi: corrGerekce,
            duzeltilmisGiris:
              corrOnay && corrModal.duzeltmeTuru !== "EKSIK_CIKIS" ? corrGirisSaat : null,
            duzeltilmisCikis:
              corrOnay && corrModal.duzeltmeTuru !== "EKSIK_GIRIS" ? corrCikisSaat : null,
          }),
        }
      );
      setAlert({ type: "success", rule: "IK-07", message: res.message });
      setCorrModal(null);
      setCorrGerekce("");
      await Promise.all([loadAll(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyAction(null);
    }
  };

  // İK-13: Erken giriş aday yeşil puanı yalnızca Sistem Yöneticisi onayı ile kesinleşir.
  const handleEarlyDecision = async (kayitId: number, onay: boolean) => {
    if (busyAction === `early-${kayitId}`) return;
    setAlert(null);
    setBusyAction(`early-${kayitId}`);
    try {
      const res = await apiRequest<{ success: boolean; message: string; kayit: DevamKaydi }>(
        `/admin-finance/early-checkins/${kayitId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ onay }),
        }
      );
      setEarlyCheckIns((prev) =>
        prev.map((item) => (item.kayitId === kayitId ? { ...item, ...res.kayit } : item))
      );
      setAlert({ type: "success", rule: "IK-13", message: res.message });
      await Promise.all([loadAll(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyAction(null);
    }
  };

  // İK-06: Çalışma gününde girişi ve onaylı izni olmayan aktif çalışanlar DEVAMSIZ işaretlenir.
  const handleMarkAbsent = async () => {
    if (busyAction === "mark-absent") return;
    setAlert(null);
    setBusyAction("mark-absent");
    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/admin-finance/attendance/mark-absent", {
        method: "POST",
        body: JSON.stringify({ tarih: absentDate }),
      });
      setAlert({ type: "success", rule: "IK-06", message: res.message });
      await loadAll();
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction === "create-user") return;
    setAlert(null);
    setBusyAction("create-user");
    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/admin-finance/users", {
        method: "POST",
        body: JSON.stringify({
          kullaniciAdi: newUsername,
          sifre: newPassword,
          ad: newAd,
          soyad: newSoyad,
          eposta: newEmail,
          rol: newRol,
          departmanId: newDeptId ? Number(newDeptId) : null,
        }),
      });
      setAlert({ type: "success", rule: "UC-10", message: res.message });
      setNewUsername("");
      setNewAd("");
      setNewSoyad("");
      setNewEmail("");
      await loadAll();
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyAction(null);
    }
  };

  // İK-01: Pasif yapılan kullanıcılar sisteme giriş yapamaz; Sistem Yöneticisi kendi hesabını pasife alamaz.
  const handleToggleUserStatus = async (kullaniciId: number, aktifMi: boolean) => {
    if (busyAction === `status-${kullaniciId}`) return;
    setAlert(null);
    setBusyAction(`status-${kullaniciId}`);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(`/admin-finance/users/${kullaniciId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ aktifMi }),
      });
      setAlert({ type: "success", rule: "IK-01", message: res.message });
      await loadAll();
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyAction(null);
    }
  };

  // İK-02: Rol yetkisi değişikliği yalnızca Sistem Yöneticisi tarafından yapılır ve loglanır.
  const handleRoleChange = async (kullaniciId: number, rol: Rol) => {
    if (busyAction === `role-${kullaniciId}`) return;
    setAlert(null);
    setBusyAction(`role-${kullaniciId}`);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(`/admin-finance/users/${kullaniciId}/role`, {
        method: "PATCH",
        body: JSON.stringify({ rol }),
      });
      setAlert({ type: "success", rule: "IK-02", message: res.message });
      await Promise.all([loadAll(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction === "create-dept") return;
    setAlert(null);
    setBusyAction("create-dept");
    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/admin-finance/departments", {
        method: "POST",
        body: JSON.stringify({ departmanAdi: newDeptName }),
      });
      setAlert({ type: "success", rule: "UC-10", message: res.message });
      setNewDeptName("");
      await loadAll();
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings || busyAction === "save-settings") return;
    setAlert(null);
    setBusyAction("save-settings");
    try {
      const res = await apiRequest<{ success: boolean; message: string; ayarlar: SistemAyarlari }>(
        "/admin-finance/settings",
        {
          method: "PUT",
          body: JSON.stringify(settings),
        }
      );
      setSettings(res.ayarlar);
      setAlert({ type: "success", rule: "UC-10", message: res.message });
      await loadAll();
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyAction(null);
    }
  };

  // İK-01 & İK-02: Sistem Yöneticisi geçici şifre tanımlar, kullanıcıya güvenlik bildirimi ve denetim logu oluşturur.
  const handleResetUserPassword = async (e: React.FormEvent, kullaniciId: number) => {
    e.preventDefault();
    if (busyAction === `reset-pw-${kullaniciId}`) return;
    setAlert(null);
    if (resetPasswordValue.trim().length < 6) {
      setAlert({
        type: "error",
        rule: "IK-01",
        message: "Yeni şifre en az 6 karakter olmalıdır.",
      });
      return;
    }

    setBusyAction(`reset-pw-${kullaniciId}`);
    try {
      const res = await resetUserPassword(kullaniciId, resetPasswordValue);
      setAlert({ type: "success", rule: "IK-01", message: res.message });
      setResetTargetUserId(null);
      setResetPasswordValue("");
      const unreadResetNotifs = bildirimler.filter(
        (b) => !b.okunduMu && b.baslik === "Şifre Sıfırlama Talebi" && b.ilgiliKayitId === kullaniciId
      );
      await Promise.all([
        ...unreadResetNotifs.map((b) => markNotificationRead(b.bildirimId)),
        loadAll(),
      ]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleJumpToPasswordReset = (targetUserId: number) => {
    setAlert(null);
    setResetPasswordValue("");
    setResetTargetUserId(targetUserId);
    setPendingScrollToReset(true);
  };

  const netBonusOrDeduction = useMemo(() => {
    if (!onizleme) return 0;
    return (onizleme.ornekPrimTutari || 0) - (onizleme.ornekKesintiTutari || 0);
  }, [onizleme]);

  return (
    <div className="space-y-6 bg-[#F8FAFC] p-1">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Yönetim ve Mali Özet</h2>
        <p className="text-sm text-slate-500">
          Devam Raporları, Aylık Mali Özet (IK-14), Düzeltme & Erken Giriş Onayları (IK-07, IK-13) ve Sistem Ayarları
        </p>
      </div>

      <AlertBanner alert={alert} onClose={() => setAlert(null)} />

      {/* 6 Sekmeli Temiz Navigasyon */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("reports")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            activeTab === "reports"
              ? "bg-[#2563EB] text-white shadow-xs"
              : "border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <FileText className="h-4 w-4" />
          Devam Raporları
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("finance")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            activeTab === "finance"
              ? "bg-[#2563EB] text-white shadow-xs"
              : "border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Calculator className="h-4 w-4" />
          Aylık Mali Özet (IK-14)
        </button>

        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab("corrections")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === "corrections"
                  ? "bg-[#2563EB] text-white shadow-xs"
                  : "border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              Düzeltme, Erken Giriş & Devamsızlık
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("users")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === "users"
                  ? "bg-[#2563EB] text-white shadow-xs"
                  : "border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Users className="h-4 w-4" />
              Kullanıcılar ve Birimler
              {pendingResetRequests.length > 0 && (
                <span className="ml-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#FFF3DB] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#855000]">
                  {pendingResetRequests.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("settings")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === "settings"
                  ? "bg-[#2563EB] text-white shadow-xs"
                  : "border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Settings className="h-4 w-4" />
              Sistem Ayarları
            </button>
          </>
        )}

        {(isAdmin || isIK) && (
          <button
            type="button"
            onClick={() => setActiveTab("logs")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === "logs"
                ? "bg-[#2563EB] text-white shadow-xs"
                : "border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <History className="h-4 w-4" />
            Denetim İzi (Logs)
          </button>
        )}
      </div>

      {/* TAB 1: DEVAM RAPORLARI (UC-09 / IK-02) */}
      {activeTab === "reports" && (
        <div className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          {/* Özet Kartlar */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <span className="text-xs font-semibold text-slate-500">Toplam Kayıt</span>
              <p className="mt-1 text-xl font-bold text-slate-900">{reportSummary.kayitSayisi}</p>
            </div>
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3.5">
              <span className="text-xs font-semibold text-emerald-700">Kesinleşen Yeşil Puan</span>
              <p className="mt-1 text-xl font-bold text-emerald-800">{reportSummary.toplamYesil}</p>
            </div>
            <div className="rounded-xl border border-rose-200/80 bg-rose-50/60 p-3.5">
              <span className="text-xs font-semibold text-rose-700">Kırmızı Puan</span>
              <p className="mt-1 text-xl font-bold text-rose-800">{reportSummary.toplamKirmizi}</p>
            </div>
            <div className="rounded-xl border border-slate-300/80 bg-slate-100/80 p-3.5">
              <span className="text-xs font-semibold text-slate-700">Aşırı Geç Kayıt</span>
              <p className="mt-1 text-xl font-bold text-slate-950">{reportSummary.asiriGecSayisi}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Başlangıç</label>
              <LatinDateTimeInput
                type="date"
                value={baslangic}
                onValueChange={(value) => setBaslangic(value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Bitiş</label>
              <LatinDateTimeInput
                type="date"
                value={bitis}
                onValueChange={(value) => setBitis(value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            {(isIK || isAdmin) && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Departman</label>
                <select
                  value={filterDeptId}
                  onChange={(e) => setFilterDeptId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Tüm Şirket</option>
                  {departmanlar.map((d) => (
                    <option key={d.departmanId} value={d.departmanId}>
                      {d.departmanAdi}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <button
              type="button"
              onClick={loadReports}
              className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
            >
              Raporu Filtrele
            </button>
          </div>

          {emptyReportMessage ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
              {emptyReportMessage}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Tarih</th>
                    <th className="px-3 py-2.5">Çalışan</th>
                    <th className="px-3 py-2.5">Departman</th>
                    <th className="px-3 py-2.5">Durum</th>
                    <th className="px-3 py-2.5">Yeşil</th>
                    <th className="px-3 py-2.5">Kırmızı</th>
                    <th className="px-3 py-2.5">Puan / Durum Gerekçesi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportRecords.map((r) => (
                    <tr key={r.kayitId} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2.5 font-medium text-slate-900">{r.tarih.slice(0, 10)}</td>
                      <td className="px-3 py-2.5 text-slate-800">
                        {r.calisan?.ad} {r.calisan?.soyad}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{r.calisan?.departman?.departmanAdi ?? "-"}</td>
                      <td className="px-3 py-2.5">
                        <StatusBadge value={r.durum} />
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-emerald-700">{r.kesinlesenYesilPuan}</td>
                      <td className="px-3 py-2.5 font-semibold text-rose-700">{r.kirmiziPuan}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">{getScoreReasonLabel(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AYLIK MALI OZET & KILITLEME (UC-09 / IK-14) */}
      {activeTab === "finance" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <h3 className="text-base font-semibold text-slate-900">Aylık Mali Özet ve Dönem Kilitleme (IK-14)</h3>
            <p className="mt-1 text-xs text-slate-500">
              Çalışan, yıl ve ay seçerek dönemi önizleyebilir; İK/Hesap rolü ile dönemi kilitleyebilirsiniz (Dönemi Kilitle).
            </p>

            <div className="mt-4 flex flex-wrap items-end gap-3">
              {users.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Çalışan</label>
                  <select
                    value={finCalisanId}
                    onChange={(e) => setFinCalisanId(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    {users.map((u) => (
                      <option key={u.kullaniciId} value={u.kullaniciId}>
                        {u.ad} {u.soyad} ({u.rol})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Yıl</label>
                <LatinNumberInput
                  value={finYil}
                  onValueChange={(value) => setFinYil(value)}
                  className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Ay</label>
                <LatinNumberInput
                  value={finAy}
                  onValueChange={(value) => setFinAy(value)}
                  className="w-20 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => loadFinance()}
                className="rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                Önizle
              </button>
              {isIK && (
                <button
                  type="button"
                  disabled={busyAction === "lock-fin" || Boolean(onizleme?.kilitliMi)}
                  onClick={handleLockFinance}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-400"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {busyAction === "lock-fin"
                    ? "Kilitleniyor..."
                    : onizleme?.kilitliMi
                      ? "Dönem Kilitlendi"
                      : "Dönemi Kilitle"}
                </button>
              )}
            </div>

            {onizleme && (
              <>
                {/* 4 Temel Mali Kart: Yeşil Puan, Kırmızı Puan, Prim/Kesinti, Net (TL) */}
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4">
                    <span className="text-xs font-semibold text-emerald-700">Yeşil Puan</span>
                    <p className="mt-1 text-2xl font-bold text-emerald-800">{onizleme.toplamYesilPuan}</p>
                    <span className="text-[11px] text-emerald-700/80">Prim: {onizleme.ornekPrimTutari} TL</span>
                  </div>
                  <div className="rounded-xl border border-rose-200/80 bg-rose-50/50 p-4">
                    <span className="text-xs font-semibold text-rose-700">Kırmızı Puan</span>
                    <p className="mt-1 text-2xl font-bold text-rose-800">{onizleme.toplamKirmiziPuan}</p>
                    <span className="text-[11px] text-rose-700/80">Kesinti: {onizleme.ornekKesintiTutari} TL</span>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                    <span className="text-xs font-semibold text-slate-600">Prim / Kesinti Farkı</span>
                    <p className="mt-1 text-2xl font-bold text-slate-900">
                      {netBonusOrDeduction >= 0 ? `+${netBonusOrDeduction}` : netBonusOrDeduction} TL
                    </p>
                    <span className="text-[11px] text-slate-500">
                      İzinli: {onizleme.toplamIzinliGun}g • Devamsız: {onizleme.toplamDevamsizGun}g
                    </span>
                  </div>
                  <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 p-4">
                    <span className="text-xs font-semibold text-[#2563EB]">Net (TL)</span>
                    <p className="mt-1 text-2xl font-bold text-[#2563EB]">{onizleme.netMaliFark} TL</p>
                    <span className="text-[11px] text-slate-600">
                      {onizleme.kilitliMi ? "Kilitli Dönem" : "Açık Önizleme"}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-2.5 text-xs">
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                      onizleme.kilitliMi ? "bg-slate-900 text-white" : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {onizleme.kilitliMi ? "KİLİTLİ DÖNEM" : "AÇIK ÖNİZLEME"}
                  </span>
                  <span className="text-slate-600">{onizleme.kilitDurumuMesaji}</span>
                </div>
              </>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <h3 className="mb-3 text-base font-semibold text-slate-900">Geçmiş Dönemler ve Kilitli Mali Özetler</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Dönem</th>
                    <th className="px-3 py-2.5">Çalışan</th>
                    <th className="px-3 py-2.5">Yeşil</th>
                    <th className="px-3 py-2.5">Kırmızı</th>
                    <th className="px-3 py-2.5">Prim / Kesinti</th>
                    <th className="px-3 py-2.5">Net (TL)</th>
                    <th className="px-3 py-2.5">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ozetler.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                        Henüz kilitlenmiş aylık mali özet bulunmuyor.
                      </td>
                    </tr>
                  ) : (
                    ozetler.map((o) => (
                      <tr key={o.ozetId} className="hover:bg-slate-50/80">
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {o.yil}-{String(o.ay).padStart(2, "0")}
                        </td>
                        <td className="px-3 py-2.5 text-slate-800">
                          {o.calisan?.ad} {o.calisan?.soyad}
                        </td>
                        <td className="px-3 py-2.5 text-emerald-700 font-semibold">{o.toplamYesilPuan}</td>
                        <td className="px-3 py-2.5 text-rose-700 font-semibold">{o.toplamKirmiziPuan}</td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {o.ornekPrimTutari} TL / {o.ornekKesintiTutari} TL
                        </td>
                        <td className="px-3 py-2.5 font-bold text-[#2563EB]">{o.netMaliFark} TL</td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">
                            <Lock className="h-3 w-3" /> Kilitli
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DUZELTME (MASTER-DETAIL), ERKEN GIRIS ONAYI VE DEVAMSIZLIK */}
      {activeTab === "corrections" && isAdmin && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <h3 className="mb-3 text-base font-semibold text-slate-900">Devam Düzeltme Talepleri — Master-Detail (IK-07)</h3>
            {corrections.length === 0 ? (
              <p className="py-4 text-sm text-slate-500">Düzeltme talebi bulunamadı.</p>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Master Liste */}
                <div className="space-y-2 lg:col-span-5">
                  {corrections.map((c) => {
                    const active = selectedCorrection?.talepId === c.talepId;
                    return (
                      <button
                        key={c.talepId}
                        type="button"
                        onClick={() => setSelectedCorrectionId(c.talepId)}
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          active
                            ? "border-[#2563EB] bg-blue-50/40"
                            : "border-slate-200/80 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            {c.calisan?.ad} {c.calisan?.soyad}
                          </span>
                          <StatusBadge value={c.durum} />
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {c.tarih.slice(0, 10)} • {c.duzeltmeTuru}
                        </p>
                        <p className="mt-1 line-clamp-1 text-xs text-slate-700">{c.gerekce}</p>
                      </button>
                    );
                  })}
                </div>

                {/* Detail Kartı */}
                {selectedCorrection && (
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 lg:col-span-7">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          Talep #{selectedCorrection.talepId} — {selectedCorrection.calisan?.ad}{" "}
                          {selectedCorrection.calisan?.soyad}
                        </h4>
                        <p className="text-xs text-slate-500">
                          Tarih: {selectedCorrection.tarih.slice(0, 10)} • Tür: {selectedCorrection.duzeltmeTuru}
                        </p>
                      </div>
                      <StatusBadge value={selectedCorrection.durum} />
                    </div>

                    <div className="mt-3 space-y-2 text-xs text-slate-700">
                      <p>
                        <span className="font-semibold text-slate-900">Çalışan Gerekçesi:</span>{" "}
                        {selectedCorrection.gerekce}
                      </p>
                      {selectedCorrection.kararGerekcesi && (
                        <p>
                          <span className="font-semibold text-slate-900">Karar Gerekçesi:</span>{" "}
                          {selectedCorrection.kararGerekcesi}
                        </p>
                      )}
                    </div>

                    {selectedCorrection.durum === TalepDurumu.BEKLIYOR && (
                      <div className="mt-4">
                        <button
                          type="button"
                          onClick={() => {
                            setAlert(null);
                            setCorrModal(selectedCorrection);
                            setCorrOnay(true);
                            setCorrGerekce("");
                            setCorrGirisSaat("09:00");
                            setCorrCikisSaat("17:00");
                          }}
                          className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
                        >
                          Karar Ver
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-base font-semibold text-slate-900">Erken Giriş Yeşil Puan Onayı (IK-13)</h3>
              <div className="space-y-2">
                {earlyCheckIns.length === 0 ? (
                  <p className="text-sm text-slate-500">Erken giriş kaydı bulunamadı.</p>
                ) : (
                  earlyCheckIns.map((k) => {
                    const durum =
                      k.onayDurumu ??
                      (k.erkenGirisOnaylandiMi || k.kesinlesenYesilPuan > 0 ? "ONAYLANDI" : "BEKLIYOR");
                    const isPending = durum === "BEKLIYOR";
                    const isBusy = busyAction === `early-${k.kayitId}`;

                    return (
                      <div
                        key={k.kayitId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 p-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {k.calisan?.ad} {k.calisan?.soyad} • {k.tarih.slice(0, 10)}
                          </p>
                          <p className="text-slate-500">
                            Aday Yeşil: {k.adayYesilPuan} | Kesinleşen: {k.kesinlesenYesilPuan} |{" "}
                            {durum === "ONAYLANDI"
                              ? "Onaylandı"
                              : durum === "REDDEDILDI"
                                ? "Reddedildi"
                                : "Onay Bekliyor"}
                          </p>
                        </div>
                        {isPending ? (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleEarlyDecision(k.kayitId, true)}
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {isBusy ? "..." : "Onayla"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleEarlyDecision(k.kayitId, false)}
                              className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
                            >
                              {isBusy ? "..." : "Reddet"}
                            </button>
                          </div>
                        ) : (
                          <StatusBadge value={durum} />
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <h3 className="mb-2 text-base font-semibold text-slate-900">Günlük Devamsızlık Kontrolü (IK-06)</h3>
              <p className="text-xs text-slate-500">
                Seçilen çalışma gününde girişi ve onaylı izni olmayan aktif çalışanları DEVAMSIZ olarak işaretler.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <LatinDateTimeInput
                  type="date"
                  value={absentDate}
                  onValueChange={(value) => setAbsentDate(value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={busyAction === "mark-absent"}
                  onClick={handleMarkAbsent}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {busyAction === "mark-absent" ? "Çalıştırılıyor..." : "Devamsızlık Kontrolünü Çalıştır"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: KULLANICI & DEPARTMAN YONETIMI (UC-10 / IK-01, IK-02) */}
      {activeTab === "users" && isAdmin && (
        <div className="space-y-6">
          {user?.rol === Rol.SISTEM_YONETICISI && pendingResetRequests.length > 0 && (
            <div
              role="region"
              aria-label="Bekleyen şifre sıfırlama talepleri"
              className="rounded-[11px] border border-[#F0D290] bg-[#FFF3DB] p-4 text-[#855000] shadow-xs"
            >
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] font-semibold">
                  <AlertTriangle size={16} strokeWidth={1.5} className="shrink-0 text-[#855000]" />
                  <span>
                    Bekleyen Şifre Sıfırlama / Giriş Desteği Talepleri ({pendingResetRequests.length})
                  </span>
                </div>
                <span className="text-[11px] font-medium text-[#855000]/80">
                  İlgili kullanıcı satırında geçici şifre tanımlamak için tıklayın
                </span>
              </div>

              <div className="space-y-2">
                {pendingResetRequests.map((reqItem) => (
                  <div
                    key={reqItem.kullaniciId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[7px] border border-[#E6C378]/70 bg-white/85 px-3 py-2.5 text-[12px]"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-[#172347]">@{reqItem.username}</span>
                        {reqItem.fullName && (
                          <span className="font-medium text-[#172347]">({reqItem.fullName})</span>
                        )}
                        <span className="text-[11px] tabular-nums text-[#855000]">
                          - {new Date(reqItem.timestamp).toLocaleString("tr-TR-u-nu-latn", { timeZone: "Europe/Istanbul" })}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#855000]">
                        {reqItem.contact ? (
                          <>
                            <span className="font-semibold">İletişim:</span> {reqItem.contact}
                          </>
                        ) : (
                          "İletişim bilgisi belirtilmedi."
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleJumpToPasswordReset(reqItem.kullaniciId)}
                      className="inline-flex min-h-[33px] shrink-0 items-center gap-1.5 rounded-[7px] bg-[#2563EB] px-3 text-[11.5px] font-medium text-white transition-all duration-150 hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <KeyRound size={13} strokeWidth={1.5} />
                      Şifre Sıfırla
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleCreateUser}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-2"
            >
              <h3 className="mb-3 text-base font-semibold text-slate-900">Yeni Kullanıcı Hesabı Oluştur</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="Kullanıcı adı"
                  required
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newAd}
                  onChange={(e) => setNewAd(e.target.value)}
                  placeholder="Ad"
                  required
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newSoyad}
                  onChange={(e) => setNewSoyad(e.target.value)}
                  placeholder="Soyad"
                  required
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="E-posta"
                  required
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Şifre"
                  required
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <select
                  value={newRol}
                  onChange={(e) => setNewRol(e.target.value as Rol)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  {Object.values(Rol).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  value={newDeptId}
                  onChange={(e) => setNewDeptId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  {departmanlar.map((d) => (
                    <option key={d.departmanId} value={d.departmanId}>
                      {d.departmanAdi}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={busyAction === "create-user"}
                  className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                >
                  {busyAction === "create-user" ? "Oluşturuluyor..." : "Kullanıcı Oluştur"}
                </button>
              </div>
            </form>

            <form
              onSubmit={handleCreateDepartment}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
            >
              <h3 className="mb-3 text-base font-semibold text-slate-900">Departman Oluştur</h3>
              <input
                type="text"
                value={newDeptName}
                onChange={(e) => setNewDeptName(e.target.value)}
                placeholder="Örn: Ar-Ge ve Yapay Zeka"
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={busyAction === "create-dept"}
                className="mt-3 w-full rounded-xl bg-[#2563EB] py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                {busyAction === "create-dept" ? "Ekleniyor..." : "Departman Ekle"}
              </button>
              <div className="mt-4 space-y-1 text-xs text-slate-600">
                {departmanlar.map((d) => (
                  <p key={d.departmanId}>
                    - {d.departmanAdi} ({d._count?.calisanlar ?? 0} kişi)
                  </p>
                ))}
              </div>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">Kullanıcı Listesi, Aktiflik & Rol Yönetimi</h3>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="İsim veya kullanıcı ara..."
                    className="rounded-xl border border-slate-300 py-1.5 pr-3 pl-8 text-xs"
                  />
                </div>
                <select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                >
                  <option value="">Tüm Roller</option>
                  {Object.values(Rol).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Kullanıcı</th>
                    <th className="px-3 py-2.5">Departman</th>
                    <th className="px-3 py-2.5">Rol (IK-02)</th>
                    <th className="px-3 py-2.5">Durum (IK-01)</th>
                    {user?.rol === Rol.SISTEM_YONETICISI && (
                      <th className="px-3 py-2.5">Şifre Yönetimi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const isSelf = u.kullaniciId === user?.kullaniciId;
                    const roleBusy = busyAction === `role-${u.kullaniciId}`;
                    const statusBusy = busyAction === `status-${u.kullaniciId}`;
                    const isResetOpen = resetTargetUserId === u.kullaniciId;

                    return (
                      <tr
                        key={u.kullaniciId}
                        ref={(el) => {
                          rowRefs.current[u.kullaniciId] = el;
                        }}
                        className={isResetOpen ? "bg-[#EEF2FF]/45 transition-colors" : "hover:bg-slate-50/70"}
                      >
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-slate-900">
                            {u.ad} {u.soyad}
                          </p>
                          <p className="text-xs text-slate-500">@{u.kullaniciAdi}</p>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">{u.departman?.departmanAdi ?? "-"}</td>
                        <td className="px-3 py-2.5">
                          <select
                            value={u.rol}
                            disabled={roleBusy}
                            onChange={(e) => handleRoleChange(u.kullaniciId, e.target.value as Rol)}
                            className="rounded-lg border border-slate-300 px-2 py-1 text-xs disabled:opacity-50"
                          >
                            {Object.values(Rol).map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            disabled={statusBusy || isSelf}
                            onClick={() => handleToggleUserStatus(u.kullaniciId, !u.aktifMi)}
                            title={isSelf ? "Kendi hesabınızı pasife alamazsınız (IK-01)" : undefined}
                            className={`rounded-lg px-3 py-1 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                              u.aktifMi
                                ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                : "bg-rose-100 text-rose-800 hover:bg-rose-200"
                            }`}
                          >
                            {statusBusy
                              ? "Güncelleniyor..."
                              : isSelf
                                ? "Aktif (Kendi Hesabınız)"
                                : u.aktifMi
                                  ? "Aktif (Pasife Al)"
                                  : "Pasif (Aktifleştir)"}
                          </button>
                        </td>
                        {user?.rol === Rol.SISTEM_YONETICISI && (
                          <td className="px-3 py-2.5">
                            {isResetOpen ? (
                              <form
                                onSubmit={(e) => handleResetUserPassword(e, u.kullaniciId)}
                                className="flex flex-wrap items-center gap-1.5"
                              >
                                <input
                                  ref={resetInputRef}
                                  type="password"
                                  minLength={6}
                                  required
                                  disabled={busyAction !== null}
                                  value={resetPasswordValue}
                                  onChange={(e) => setResetPasswordValue(e.target.value)}
                                  placeholder="Yeni şifre (en az 6 karakter)"
                                  className="h-[33px] w-44 rounded-[7px] border border-[#E0E7F2] bg-white px-2.5 text-[12px] text-[#172347] placeholder:text-[#8E9DBB] focus:border-[#2563EB] focus:outline-none disabled:opacity-50"
                                />
                                <button
                                  type="submit"
                                  disabled={busyAction !== null}
                                  className="inline-flex min-h-[33px] items-center justify-center rounded-[7px] bg-[#2563EB] px-3 text-[11.5px] font-medium text-white transition-all duration-150 hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {busyAction === `reset-pw-${u.kullaniciId}` ? "Sıfırlanıyor..." : "Şifre Sıfırla"}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyAction !== null}
                                  onClick={() => {
                                    setResetTargetUserId(null);
                                    setResetPasswordValue("");
                                  }}
                                  className="inline-flex min-h-[33px] items-center justify-center rounded-[7px] border border-[#E0E7F2] bg-white px-2.5 text-[11.5px] font-medium text-[#5B6B8C] transition-all duration-150 hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  İptal
                                </button>
                              </form>
                            ) : (
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => {
                                  setAlert(null);
                                  setResetTargetUserId(u.kullaniciId);
                                  setResetPasswordValue("");
                                }}
                                className="inline-flex min-h-[33px] items-center gap-1.5 rounded-[7px] border border-[#E0E7F2] bg-white px-2.5 text-[11.5px] font-medium text-[#172347] transition-all duration-150 hover:border-[#2563EB]/40 hover:bg-blue-50 hover:text-[#2563EB] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <KeyRound size={13} strokeWidth={1.5} />
                                Şifre Sıfırla
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SISTEM AYARLARI (50m KONUM DAIRE DIYAGRAMI + MESAİ & PUAN AYARLARI) */}
      {activeTab === "settings" && isAdmin && settings && (
        <form onSubmit={handleSaveSettings} className="space-y-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* 50m Ofis Yarıçapı Dairesel Gösterim Kartı */}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 text-center">
              <div className="relative flex h-36 w-36 items-center justify-center rounded-full border-2 border-dashed border-[#2563EB]/60 bg-[#2563EB]/10">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#2563EB] text-white shadow-sm">
                  <MapPin className="h-5 w-5" />
                </div>
                <span className="absolute -bottom-2.5 rounded-full border border-blue-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#2563EB]">
                  {settings.kabulYaricapiMetre} m Alan
                </span>
              </div>
              <p className="mt-5 text-xs font-semibold text-slate-800">Şirket Ofis Konum Merkezi</p>
              <p className="mt-1 font-mono text-[11px] text-slate-500">
                ({settings.sirketEnlem}, {settings.sirketBoylam})
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Maks. Belirsizlik: {settings.maksimumBelirsizlikMetre} m • {settings.zamanDilimi}
              </p>
            </div>

            {/* Ayar Alanları */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Şirket Enlem</label>
                <LatinNumberInput
                  decimal
                  value={settings.sirketEnlem}
                  onValueChange={(value) => setSettings({ ...settings, sirketEnlem: Number(value) })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Şirket Boylam</label>
                <LatinNumberInput
                  decimal
                  value={settings.sirketBoylam}
                  onValueChange={(value) => setSettings({ ...settings, sirketBoylam: Number(value) })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Kabul Yarıçapı (m)</label>
                <LatinNumberInput
                  value={settings.kabulYaricapiMetre}
                  onValueChange={(value) => setSettings({ ...settings, kabulYaricapiMetre: Number(value) })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Maksimum GPS Belirsizliği (m)</label>
                <LatinNumberInput
                  value={settings.maksimumBelirsizlikMetre}
                  onValueChange={(value) => setSettings({ ...settings, maksimumBelirsizlikMetre: Number(value) })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Mesai Başlangıç (SS:DD)</label>
                <LatinDateTimeInput
                  type="time"
                  value={settings.mesaiBaslangic}
                  onValueChange={(value) => setSettings({ ...settings, mesaiBaslangic: value })}
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Mesai Bitiş (SS:DD)</label>
                <LatinDateTimeInput
                  type="time"
                  value={settings.mesaiBitis}
                  onValueChange={(value) => setSettings({ ...settings, mesaiBitis: value })}
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">5 Yeşil Puan Primi (TL)</label>
                <LatinNumberInput
                  decimal
                  value={settings.yesilPuanPrimTutari}
                  onValueChange={(value) => setSettings({ ...settings, yesilPuanPrimTutari: Number(value) })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">1 Kırmızı Puan Kesintisi (TL)</label>
                <LatinNumberInput
                  decimal
                  value={settings.kirmiziPuanKesintiTutari}
                  onValueChange={(value) => setSettings({ ...settings, kirmiziPuanKesintiTutari: Number(value) })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-600">Zaman Dilimi</label>
                <input
                  type="text"
                  value={settings.zamanDilimi}
                  onChange={(e) => setSettings({ ...settings, zamanDilimi: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={busyAction === "save-settings"}
            className="rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            {busyAction === "save-settings" ? "Kaydediliyor..." : "Sistem Ayarlarını Kaydet"}
          </button>
        </form>
      )}

      {/* TAB 6: DENETIM IZI (IslemGecmisiLog) */}
      {activeTab === "logs" && (isAdmin || isIK) && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="mb-3 text-base font-semibold text-slate-900">Denetim İzi — Sistem İşlem Geçmişi Logları</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Zaman</th>
                  <th className="px-3 py-2.5">İşlem Yapan</th>
                  <th className="px-3 py-2.5">Tür</th>
                  <th className="px-3 py-2.5">Eski Değer</th>
                  <th className="px-3 py-2.5">Yeni Değer</th>
                  <th className="px-3 py-2.5">Gerekçe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.logId} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {new Date(log.islemZamani).toLocaleString("tr-TR-u-nu-latn", { timeZone: "Europe/Istanbul" })}
                    </td>
                    <td className="px-3 py-2.5">
                      {log.islemYapan?.ad} {log.islemYapan?.soyad}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">{log.islemTuru}</td>
                    <td className="px-3 py-2.5 text-slate-600">{log.eskiDeger}</td>
                    <td className="px-3 py-2.5 text-slate-800">{log.yeniDeger}</td>
                    <td className="px-3 py-2.5">{log.gerekce}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {corrModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Düzeltme Talebi Kararı (#{corrModal.talepId} • {corrModal.duzeltmeTuru})
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Tarih: {corrModal.tarih.slice(0, 10)} • Çalışan Gerekçesi: {corrModal.gerekce}
            </p>
            <div className="mt-3">
              <AlertBanner alert={alert} onClose={() => setAlert(null)} />
            </div>

            <div className="mt-4 flex gap-3 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setCorrOnay(true)}
                className={`flex-1 rounded-xl border py-2 ${
                  corrOnay ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-600"
                }`}
              >
                Onayla
              </button>
              <button
                type="button"
                onClick={() => setCorrOnay(false)}
                className={`flex-1 rounded-xl border py-2 ${
                  !corrOnay ? "border-rose-600 bg-rose-50 text-rose-800" : "border-slate-200 text-slate-600"
                }`}
              >
                Reddet
              </button>
            </div>

            {corrOnay && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                {corrModal.duzeltmeTuru !== "EKSIK_CIKIS" && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Düzeltilmiş Giriş</label>
                    <LatinDateTimeInput
                      type="time"
                      value={corrGirisSaat}
                      onValueChange={(value) => setCorrGirisSaat(value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                )}
                {corrModal.duzeltmeTuru !== "EKSIK_GIRIS" && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Düzeltilmiş Çıkış</label>
                    <LatinDateTimeInput
                      type="time"
                      value={corrCikisSaat}
                      onValueChange={(value) => setCorrCikisSaat(value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                )}
              </div>
            )}

            <textarea
              rows={3}
              value={corrGerekce}
              onChange={(e) => setCorrGerekce(e.target.value)}
              placeholder="Karar gerekçesi (IK-07 gereği zorunludur)..."
              className="mt-3 w-full rounded-xl border border-slate-300 p-3 text-sm"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyAction === "corr-eval"}
                onClick={() => setCorrModal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={busyAction === "corr-eval"}
                onClick={handleEvaluateCorrection}
                className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                {busyAction === "corr-eval" ? "Kaydediliyor..." : "Kararı Kaydet"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}