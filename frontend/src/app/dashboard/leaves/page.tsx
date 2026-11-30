"use client";
// Adnan Dervis - 230404935 (UC-04 Izin Talebi Olusturma, UC-05 Degerlendirme ve Iptal - IK-08, IK-09, IK-10)
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import {
  Building2,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Check,
  Clock,
  FileText,
  Info,
  ShieldAlert,
  ShieldBan,
  User,
  X,
} from "lucide-react";
import { AlertBanner } from "@/components/common/AlertBanner";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, toAlertError } from "@/services/api";
import { AlertState, IzinDurumu, IzinTalebi, IzinTuru, Rol } from "@/types/domain";

gsap.registerPlugin(useGSAP);

const ANNUAL_LEAVE_QUOTA = 20;

const IZIN_TURU_LABELS: Record<IzinTuru, string> = {
  [IzinTuru.YILLIK]: "Yıllık İzin",
  [IzinTuru.MAZERET]: "Mazeret İzni",
  [IzinTuru.SAGLIK]: "Sağlık İzni",
  [IzinTuru.UCRETSIZ]: "Ücretsiz İzin",
};

const ROL_LABELS: Record<Rol, string> = {
  [Rol.CALISAN]: "Çalışan",
  [Rol.DEPARTMAN_YONETICISI]: "Departman Yöneticisi",
  [Rol.IK_HESAP_SORUMLUSU]: "İK & Hesap Sorumlusu",
  [Rol.SISTEM_YONETICISI]: "Sistem Yöneticisi",
};

type MyLeaveFilter = "ALL" | "BEKLIYOR" | "ONAYLANDI";
type ApprovalFilter = "BEKLIYOR" | "ALL";

function calculateLeaveDays(startDateStr: string, endDateStr: string): number {
  if (!startDateStr || !endDateStr) return 0;
  const sParts = startDateStr.slice(0, 10).split("-").map(Number);
  const eParts = endDateStr.slice(0, 10).split("-").map(Number);
  if (sParts.length !== 3 || eParts.length !== 3 || sParts.some(Number.isNaN) || eParts.some(Number.isNaN)) {
    return 0;
  }
  const startUtc = Date.UTC(sParts[0], sParts[1] - 1, sParts[2]);
  const endUtc = Date.UTC(eParts[0], eParts[1] - 1, eParts[2]);
  if (endUtc < startUtc) return 0;
  return Math.floor((endUtc - startUtc) / 86400000) + 1;
}

function formatDateShort(dateStr: string): string {
  if (!dateStr) return "-";
  const parts = dateStr.slice(0, 10).split("-");
  if (parts.length !== 3) return dateStr.slice(0, 10);
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function getInitials(ad?: string, soyad?: string): string {
  const first = ad?.trim().charAt(0) ?? "";
  const last = soyad?.trim().charAt(0) ?? "";
  return (first + last).toUpperCase() || "İK";
}

export default function LeavesPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { user, refreshProfile } = useAuth();
  const [myLeaves, setMyLeaves] = useState<IzinTalebi[]>([]);
  const [teamLeaves, setTeamLeaves] = useState<IzinTalebi[]>([]);
  const [baslangicTarihi, setBaslangicTarihi] = useState("2026-12-28");
  const [bitisTarihi, setBitisTarihi] = useState("2026-12-30");
  const [izinTuru, setIzinTuru] = useState<IzinTuru>(IzinTuru.YILLIK);
  const [aciklama, setAciklama] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyLeaveId, setBusyLeaveId] = useState<number | null>(null);
  const [alert, setAlert] = useState<AlertState | null>(null);

  // Filtre ve Master-Detail secim durumlari
  const [myFilter, setMyFilter] = useState<MyLeaveFilter>("ALL");
  const [approvalFilter, setApprovalFilter] = useState<ApprovalFilter>("ALL");
  const [selectedLeaveId, setSelectedLeaveId] = useState<number | null>(null);
  const [inlineRetGerekcesi, setInlineRetGerekcesi] = useState("");

  // Ret gerekcesi modal durumu (IK-09)
  const [rejectModalId, setRejectModalId] = useState<number | null>(null);
  const [retGerekcesi, setRetGerekcesi] = useState("");

  useGSAP(
    () => {
      gsap.from(".leave-reveal", {
        y: 14,
        autoAlpha: 0,
        duration: 0.55,
        stagger: 0.06,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });
    },
    { scope: containerRef }
  );

  const isManagerOrAdmin =
    user?.rol === Rol.DEPARTMAN_YONETICISI || user?.rol === Rol.SISTEM_YONETICISI;

  const ownLeaves = useMemo(
    () => myLeaves.filter((izin) => izin.calisanId === user?.kullaniciId),
    [myLeaves, user?.kullaniciId]
  );

  // IK-09: Kendi talepleri onay listesinde gosterilmez; departman/sistem yoneticisi talepleri sadece Sistem Yoneticisine gosterilir.
  const pendingApprovals = useMemo(
    () =>
      teamLeaves.filter(
        (izin) =>
          izin.calisanId !== user?.kullaniciId &&
          (user?.rol === Rol.SISTEM_YONETICISI ||
            (izin.calisan?.rol !== Rol.DEPARTMAN_YONETICISI && izin.calisan?.rol !== Rol.SISTEM_YONETICISI))
      ),
    [teamLeaves, user?.kullaniciId, user?.rol]
  );

  // KPI hesaplamalari
  const kpiStats = useMemo(() => {
    let usedAnnualDays = 0;
    let totalApprovedDays = 0;
    let pendingCount = 0;
    let approvedCount = 0;

    for (const izin of ownLeaves) {
      const days = calculateLeaveDays(izin.baslangicTarihi, izin.bitisTarihi);
      if (izin.durum === IzinDurumu.ONAYLANDI) {
        totalApprovedDays += days;
        approvedCount += 1;
        if (izin.izinTuru === IzinTuru.YILLIK) {
          usedAnnualDays += days;
        }
      } else if (izin.durum === IzinDurumu.BEKLIYOR) {
        pendingCount += 1;
      }
    }

    const remainingAnnualDays = Math.max(0, ANNUAL_LEAVE_QUOTA - usedAnnualDays);
    return {
      remainingAnnualDays,
      usedAnnualDays,
      totalApprovedDays,
      pendingCount,
      approvedCount,
    };
  }, [ownLeaves]);

  const filteredOwnLeaves = useMemo(() => {
    if (myFilter === "BEKLIYOR") {
      return ownLeaves.filter((izin) => izin.durum === IzinDurumu.BEKLIYOR);
    }
    if (myFilter === "ONAYLANDI") {
      return ownLeaves.filter((izin) => izin.durum === IzinDurumu.ONAYLANDI);
    }
    return ownLeaves;
  }, [ownLeaves, myFilter]);

  const approvalPendingCount = useMemo(
    () => pendingApprovals.filter((izin) => izin.durum === IzinDurumu.BEKLIYOR).length,
    [pendingApprovals]
  );

  const visibleApprovals = useMemo(() => {
    if (approvalFilter === "BEKLIYOR") {
      return pendingApprovals.filter((izin) => izin.durum === IzinDurumu.BEKLIYOR);
    }
    return pendingApprovals;
  }, [pendingApprovals, approvalFilter]);

  const selectedLeave = useMemo(() => {
    if (visibleApprovals.length === 0) return null;
    return visibleApprovals.find((izin) => izin.izinId === selectedLeaveId) ?? visibleApprovals[0];
  }, [visibleApprovals, selectedLeaveId]);

  const requestedDaysPreview = useMemo(
    () => calculateLeaveDays(baslangicTarihi, bitisTarihi),
    [baslangicTarihi, bitisTarihi]
  );

  const isDateRangeInvalid = Boolean(baslangicTarihi && bitisTarihi && bitisTarihi < baslangicTarihi);

  const loadLeaves = useCallback(async () => {
    try {
      const myRes = await apiRequest<{ success: boolean; izinler: IzinTalebi[] }>("/leaves/my");
      setMyLeaves(myRes.izinler);

      if (isManagerOrAdmin) {
        const teamRes = await apiRequest<{ success: boolean; izinler: IzinTalebi[] }>("/leaves/pending");
        setTeamLeaves(teamRes.izinler);
      } else {
        setTeamLeaves([]);
      }
    } catch (err) {
      setAlert(toAlertError(err));
    }
  }, [isManagerOrAdmin]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  const handleCreateLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/leaves", {
        method: "POST",
        body: JSON.stringify({ baslangicTarihi, bitisTarihi, izinTuru, aciklama }),
      });
      setAlert({ type: "success", rule: "IK-08", message: res.message });
      setAciklama("");
      await Promise.all([loadLeaves(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelLeave = async (izinId: number) => {
    setAlert(null);
    setBusyLeaveId(izinId);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(`/leaves/${izinId}/cancel`, {
        method: "PATCH",
      });
      setAlert({ type: "success", rule: "IK-10", message: res.message });
      await Promise.all([loadLeaves(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyLeaveId(null);
    }
  };

  const handleEvaluate = async (izinId: number, onaylandiMi: boolean, reason?: string) => {
    setAlert(null);
    setBusyLeaveId(izinId);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(`/leaves/${izinId}/evaluate`, {
        method: "PATCH",
        body: JSON.stringify({ onaylandiMi, retGerekcesi: reason }),
      });
      setAlert({ type: "success", rule: "IK-09", message: res.message });
      setRejectModalId(null);
      setRetGerekcesi("");
      setInlineRetGerekcesi("");
      await Promise.all([loadLeaves(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyLeaveId(null);
    }
  };

  return (
    <div ref={containerRef} className="space-y-6 text-[#172347]">
      {/* Sayfa Basligi */}
      <header className="leave-reveal flex flex-col gap-3 border-b border-[#E0E7F2] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-widest text-[#5B6B8C]">
            UC-04 &amp; UC-05 // İZİN YÖNETİM MERKEZİ
          </p>
          <h1 className="text-[27px] font-semibold tracking-tight text-[#172347]">
            İzinlerim &amp; İzin Onayları
          </h1>
          <p className="max-w-[65ch] text-xs leading-relaxed text-[#5B6B8C]">
            Tam gün izin talebi oluşturma, tarih çakışması denetimi ve yönetici onay iş akışı.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded border border-zinc-200 bg-zinc-100/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-zinc-700">
            IK-08 Çakışma
          </span>
          <span className="rounded border border-zinc-200 bg-zinc-100/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-zinc-700">
            IK-09 Öz-Onay Engeli
          </span>
          <span className="rounded border border-zinc-200 bg-zinc-100/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-zinc-700">
            IK-10 İptal Yetkisi
          </span>
        </div>
      </header>

      {/* Kural geri bildirimi (Sayfa seviyesi AlertBanner) */}
      <AlertBanner alert={alert} onClose={() => setAlert(null)} />

      {/* 3 KPI Istatistik Karti */}
      <section className="leave-reveal grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_16px_-4px_rgba(0,0,0,0.04)] transition-colors duration-200 hover:border-zinc-300">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
              Kalan yıllık izin
            </span>
            <CalendarDays size={18} strokeWidth={1.5} className="text-[#354FDE]" />
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tracking-tight text-zinc-950 tabular-nums">
              {kpiStats.remainingAnnualDays}
            </span>
            <span className="text-sm text-zinc-500">gün</span>
          </div>
          <p className="mt-2 border-t border-zinc-100 pt-2.5 text-xs text-zinc-500 tabular-nums">
            {ANNUAL_LEAVE_QUOTA} gün yıllık haktan {kpiStats.usedAnnualDays} gün onaylı yıllık izin düşüldü
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_16px_-4px_rgba(0,0,0,0.04)] transition-colors duration-200 hover:border-zinc-300">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
              Kullanılan yıllık izin
            </span>
            <CalendarCheck2 size={18} strokeWidth={1.5} className="text-emerald-600" />
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tracking-tight text-zinc-950 tabular-nums">
              {kpiStats.totalApprovedDays}
            </span>
            <span className="text-sm text-zinc-500">gün</span>
          </div>
          <p className="mt-2 border-t border-zinc-100 pt-2.5 text-xs text-zinc-500 tabular-nums">
            Toplam {kpiStats.approvedCount} onaylanmış izin kaydı
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_16px_-4px_rgba(0,0,0,0.04)] transition-colors duration-200 hover:border-zinc-300">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
              Bekleyen talep
            </span>
            <CalendarClock size={18} strokeWidth={1.5} className="text-amber-600" />
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tracking-tight text-zinc-950 tabular-nums">
              {kpiStats.pendingCount}
            </span>
            <span className="text-sm text-zinc-500">talep</span>
          </div>
          <p className="mt-2 border-t border-zinc-100 pt-2.5 text-xs text-zinc-500">
            Bekleyen talepler onaylanmadan önce iptal edilebilir (IK-10)
          </p>
        </div>
      </section>

      {/* S05: Calisan Bolumu (Izinlerim) — 2 Sutunlu Bento */}
      <section className="leave-reveal grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sol Sutun: Izin gecmisim */}
        <div className="rounded-2xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_16px_-4px_rgba(0,0,0,0.04)] lg:col-span-8">
          <div className="flex flex-col gap-3 border-b border-zinc-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-[15px] font-semibold tracking-tight text-[#172347]">İzin geçmişim</h3>
              <p className="text-xs text-[#5B6B8C]">Kişisel izin talepleriniz ve durum güncellemeleri</p>
            </div>

            {/* Temiz filtre sekmeleri */}
            <div className="inline-flex rounded-xl border border-zinc-200/80 bg-zinc-50 p-1">
              {(
                [
                  { key: "ALL", label: "Tüm talepler", count: ownLeaves.length },
                  { key: "BEKLIYOR", label: "Bekleyen", count: kpiStats.pendingCount },
                  { key: "ONAYLANDI", label: "Onaylanan", count: kpiStats.approvedCount },
                ] as const
              ).map((tab) => {
                const active = myFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setMyFilter(tab.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
                      active
                        ? "bg-white text-zinc-950 shadow-sm ring-1 ring-zinc-200/80"
                        : "text-zinc-600 hover:text-zinc-900"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                        active ? "bg-zinc-900 text-white" : "bg-zinc-200/70 text-zinc-600"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-100 bg-zinc-50/70 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-5 py-3">Tür</th>
                  <th className="px-4 py-3">Tarih aralığı</th>
                  <th className="px-4 py-3">Gün</th>
                  <th className="px-4 py-3">Durum</th>
                  <th className="px-5 py-3 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredOwnLeaves.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-sm text-zinc-500">
                      Seçili filtreye uygun izin kaydı bulunmuyor.
                    </td>
                  </tr>
                ) : (
                  filteredOwnLeaves.map((izin) => {
                    const gunSayisi = calculateLeaveDays(izin.baslangicTarihi, izin.bitisTarihi);
                    return (
                      <React.Fragment key={izin.izinId}>
                        <tr className="transition-colors duration-150 hover:bg-zinc-50/80">
                          <td className="px-5 py-3.5 align-top">
                            <div className="font-medium text-zinc-900">
                              {IZIN_TURU_LABELS[izin.izinTuru] ?? izin.izinTuru}
                            </div>
                            {izin.aciklama && (
                              <p className="mt-0.5 max-w-[30ch] truncate text-xs text-zinc-500" title={izin.aciklama}>
                                {izin.aciklama}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top font-mono text-xs text-zinc-700 tabular-nums">
                            {formatDateShort(izin.baslangicTarihi)} – {formatDateShort(izin.bitisTarihi)}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <span className="inline-flex items-center rounded-md border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 font-mono text-xs font-medium text-zinc-700 tabular-nums">
                              {gunSayisi} gün
                            </span>
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <StatusBadge value={izin.durum} />
                          </td>
                          <td className="px-5 py-3.5 text-right align-top">
                            {izin.durum === IzinDurumu.BEKLIYOR ? (
                              <button
                                type="button"
                                disabled={busyLeaveId === izin.izinId}
                                onClick={() => handleCancelLeave(izin.izinId)}
                                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-zinc-300 hover:bg-zinc-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <X size={14} strokeWidth={1.5} />
                                {busyLeaveId === izin.izinId ? "İptal ediliyor..." : "İptal et"}
                              </button>
                            ) : (
                              <span className="font-mono text-[11px] text-zinc-400">—</span>
                            )}
                          </td>
                        </tr>
                        {izin.durum === IzinDurumu.REDDEDILDI && izin.retGerekcesi && (
                          <tr className="bg-rose-50/40">
                            <td colSpan={5} className="px-5 py-2.5">
                              <div className="flex items-start gap-2 rounded-lg border border-rose-200/80 bg-rose-50/80 px-3 py-2 text-xs text-rose-800">
                                <ShieldAlert size={14} strokeWidth={1.5} className="mt-0.5 shrink-0 text-rose-600" />
                                <div>
                                  <span className="font-mono text-[10px] uppercase tracking-wider text-rose-700">
                                    Ret Gerekçesi (IK-09):
                                  </span>{" "}
                                  <span className="font-medium">{izin.retGerekcesi}</span>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sag Sutun: Yeni izin talebi formu */}
        <form
          onSubmit={handleCreateLeave}
          className="flex flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_16px_-4px_rgba(0,0,0,0.04)] lg:col-span-4"
        >
          <div>
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3.5">
              <div className="flex items-center gap-2">
                <CalendarPlus size={18} strokeWidth={1.5} className="text-[#354FDE]" />
                <h3 className="text-[15px] font-semibold tracking-tight text-[#172347]">Yeni izin talebi</h3>
              </div>
              <span className="rounded border border-zinc-200 bg-zinc-100/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-zinc-700">
                IK-08
              </span>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700">İzin türü</label>
                <select
                  value={izinTuru}
                  onChange={(e) => setIzinTuru(e.target.value as IzinTuru)}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 py-2.5 text-sm text-zinc-900 transition-colors duration-150 focus:border-[#354FDE] focus:bg-white focus:outline-none"
                >
                  <option value={IzinTuru.YILLIK}>Yıllık İzin</option>
                  <option value={IzinTuru.MAZERET}>Mazeret İzni</option>
                  <option value={IzinTuru.SAGLIK}>Sağlık İzni</option>
                  <option value={IzinTuru.UCRETSIZ}>Ücretsiz İzin</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-700">Başlangıç tarihi</label>
                  <input
                    type="date"
                    value={baslangicTarihi}
                    onChange={(e) => setBaslangicTarihi(e.target.value)}
                    required
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 py-2 text-sm text-zinc-900 tabular-nums transition-colors duration-150 focus:border-[#354FDE] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-700">Bitiş tarihi</label>
                  <input
                    type="date"
                    value={bitisTarihi}
                    onChange={(e) => setBitisTarihi(e.target.value)}
                    required
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 py-2 text-sm text-zinc-900 tabular-nums transition-colors duration-150 focus:border-[#354FDE] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Otomatik gun sayisi onizlemesi */}
              <div
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                  isDateRangeInvalid
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-zinc-200/80 bg-zinc-50/80 text-zinc-700"
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={14} strokeWidth={1.5} />
                  {isDateRangeInvalid ? "Bitiş tarihi başlangıçtan önce" : "Hesaplanan izin süresi"}
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {isDateRangeInvalid ? "Geçersiz" : `${requestedDaysPreview} gün`}
                </span>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700">Açıklama / Neden</label>
                <textarea
                  rows={3}
                  value={aciklama}
                  onChange={(e) => setAciklama(e.target.value)}
                  placeholder="İzin talebinize ait kısa açıklama giriniz..."
                  className="w-full resize-none rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 py-2.5 text-sm text-zinc-900 transition-colors duration-150 focus:border-[#354FDE] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-[7px] bg-[#354FDE] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#2940C4] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <CalendarPlus size={16} strokeWidth={1.5} />
            {submitting ? "Gönderiliyor..." : "İzin talebi gönder"}
          </button>
        </form>
      </section>

      {/* S10: Yonetici / Sistem Yoneticisi Izin Onaylari (Master-Detail) */}
      {isManagerOrAdmin && (
        <section className="leave-reveal space-y-4 pt-2">
          <div className="h-px w-full bg-gradient-to-r from-transparent via-zinc-300/60 to-transparent" />

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
                {user?.rol === Rol.SISTEM_YONETICISI
                  ? "S10 // TÜM ŞİRKET ONAY KUYRUĞU"
                  : "S10 // DEPARTMAN ONAY KUYRUĞU"}
              </p>
              <h2 className="text-lg font-medium tracking-tight text-zinc-950">İzin Onayları</h2>
            </div>

            <div className="inline-flex rounded-xl border border-zinc-200/80 bg-zinc-50 p-1">
              {(
                [
                  { key: "BEKLIYOR", label: "Bekleyenler", count: approvalPendingCount },
                  { key: "ALL", label: "Tüm talepler", count: pendingApprovals.length },
                ] as const
              ).map((tab) => {
                const active = approvalFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setApprovalFilter(tab.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
                      active
                        ? "bg-white text-zinc-950 shadow-sm ring-1 ring-zinc-200/80"
                        : "text-zinc-600 hover:text-zinc-900"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                        active ? "bg-zinc-900 text-white" : "bg-zinc-200/70 text-zinc-600"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Sol Panel: Bekleyen izinler listesi */}
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_16px_-4px_rgba(0,0,0,0.04)] lg:col-span-5">
              <div className="mb-3 flex items-center justify-between border-b border-zinc-100 pb-3">
                <h3 className="text-sm font-medium text-zinc-900">Bekleyen izinler</h3>
                <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-500 tabular-nums">
                  {visibleApprovals.length} kayıt
                </span>
              </div>

              {visibleApprovals.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 px-4 py-10 text-center text-sm text-zinc-500">
                  Değerlendirilecek izin talebi bulunamadı.
                </div>
              ) : (
                <div className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
                  {visibleApprovals.map((izin) => {
                    const isSelected = selectedLeave?.izinId === izin.izinId;
                    const days = calculateLeaveDays(izin.baslangicTarihi, izin.bitisTarihi);
                    return (
                      <button
                        key={izin.izinId}
                        type="button"
                        onClick={() => {
                          setSelectedLeaveId(izin.izinId);
                          setInlineRetGerekcesi("");
                        }}
                        className={`w-full rounded-[11px] border p-3.5 text-left transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.99] ${
                          isSelected
                            ? "border-[#354FDE] bg-[#F5F7FC] shadow-sm"
                            : "border-[#E0E7F2] bg-white hover:border-[#354FDE]/40 hover:bg-[#F5F7FC]/60"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-100 font-mono text-xs font-semibold text-zinc-700">
                              {getInitials(izin.calisan?.ad, izin.calisan?.soyad)}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-zinc-950">
                                {izin.calisan?.ad} {izin.calisan?.soyad}
                              </p>
                              <p className="truncate text-xs text-zinc-500">
                                {izin.calisan?.departman?.departmanAdi ?? "Departman atanmamış"}
                              </p>
                            </div>
                          </div>
                          <StatusBadge value={izin.durum} />
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 text-xs">
                          <span className="font-medium text-zinc-700">
                            {IZIN_TURU_LABELS[izin.izinTuru] ?? izin.izinTuru}
                          </span>
                          <span className="font-mono text-[11px] text-zinc-600 tabular-nums">
                            {formatDateShort(izin.baslangicTarihi)} – {formatDateShort(izin.bitisTarihi)} ({days}g)
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sag Panel: Secili talebin detayli inceleme karti */}
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_16px_-4px_rgba(0,0,0,0.04)] lg:col-span-7">
              {!selectedLeave ? (
                <div className="flex h-full min-h-[320px] flex-col items-center justify-center text-center text-zinc-500">
                  <FileText size={24} strokeWidth={1.5} className="mb-2 text-zinc-300" />
                  <p className="text-sm font-medium text-zinc-700">İncelemek için sol listeden bir talep seçin</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Kendi talepleriniz kural IK-09 gereği burada listelenmez.
                  </p>
                </div>
              ) : (
                (() => {
                  const detailDays = calculateLeaveDays(
                    selectedLeave.baslangicTarihi,
                    selectedLeave.bitisTarihi
                  );
                  const isAnnual = selectedLeave.izinTuru === IzinTuru.YILLIK;
                  return (
                    <div className="flex h-full flex-col justify-between space-y-5">
                      <div className="space-y-5">
                        {/* Calisan kimlik ust bilgisi */}
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100 font-mono text-sm font-semibold text-zinc-800">
                              {getInitials(selectedLeave.calisan?.ad, selectedLeave.calisan?.soyad)}
                            </div>
                            <div>
                              <h3 className="text-base font-medium tracking-tight text-zinc-950">
                                {selectedLeave.calisan?.ad} {selectedLeave.calisan?.soyad}
                              </h3>
                              <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                                <span className="inline-flex items-center gap-1">
                                  <Building2 size={14} strokeWidth={1.5} />
                                  {selectedLeave.calisan?.departman?.departmanAdi ?? "-"}
                                </span>
                                {selectedLeave.calisan?.rol && (
                                  <span className="inline-flex items-center gap-1">
                                    <User size={14} strokeWidth={1.5} />
                                    {ROL_LABELS[selectedLeave.calisan.rol] ?? selectedLeave.calisan.rol}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                              #{selectedLeave.izinId}
                            </span>
                            <StatusBadge value={selectedLeave.durum} />
                          </div>
                        </div>

                        {/* Tarih, tur ve gun bilgileri */}
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/70 p-3">
                            <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">İzin türü</p>
                            <p className="mt-1 text-sm font-medium text-zinc-900">
                              {IZIN_TURU_LABELS[selectedLeave.izinTuru] ?? selectedLeave.izinTuru}
                            </p>
                          </div>
                          <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/70 p-3">
                            <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">Başlangıç</p>
                            <p className="mt-1 font-mono text-sm font-medium text-zinc-900 tabular-nums">
                              {formatDateShort(selectedLeave.baslangicTarihi)}
                            </p>
                          </div>
                          <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/70 p-3">
                            <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">Bitiş</p>
                            <p className="mt-1 font-mono text-sm font-medium text-zinc-900 tabular-nums">
                              {formatDateShort(selectedLeave.bitisTarihi)}
                            </p>
                          </div>
                          <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/70 p-3">
                            <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">Toplam süre</p>
                            <p className="mt-1 font-mono text-sm font-semibold text-zinc-950 tabular-nums">
                              {detailDays} gün
                            </p>
                          </div>
                        </div>

                        {/* Talep aciklamasi */}
                        <div className="rounded-xl border border-zinc-200/70 bg-white p-4">
                          <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                            Çalışan açıklaması
                          </p>
                          <p className="mt-1.5 text-sm leading-relaxed text-zinc-700">
                            {selectedLeave.aciklama?.trim()
                              ? selectedLeave.aciklama
                              : "Çalışan tarafından ek açıklama girilmedi."}
                          </p>
                        </div>

                        {/* Bakiye etkisi ozeti */}
                        <div className="flex items-start gap-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-3 text-xs text-zinc-700">
                          <Info size={16} strokeWidth={1.5} className="mt-0.5 shrink-0 text-[#354FDE]" />
                          <div>
                            <span className="font-medium text-zinc-900">Bakiye etkisi: </span>
                            {isAnnual
                              ? `Onaylandığında çalışanın ${ANNUAL_LEAVE_QUOTA} günlük yıllık izin bakiyesinden ${detailDays} gün düşülecektir.`
                              : `${IZIN_TURU_LABELS[selectedLeave.izinTuru]} kategorisindedir; çalışanın yıllık izin kotasından düşüm yapılmaz.`}
                          </div>
                        </div>

                        {selectedLeave.retGerekcesi && (
                          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-rose-700">
                              Kayıtlı Ret Gerekçesi (IK-09):
                            </span>
                            <p className="mt-1 font-medium">{selectedLeave.retGerekcesi}</p>
                          </div>
                        )}
                      </div>

                      {/* Karar / Iptal alani */}
                      <div className="border-t border-zinc-100 pt-4">
                        {selectedLeave.durum === IzinDurumu.BEKLIYOR && (
                          <div className="space-y-3">
                            <div>
                              <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                                Ret gerekçesi (Reddetme işlemi için IK-09 gereği zorunludur)
                              </label>
                              <input
                                type="text"
                                value={inlineRetGerekcesi}
                                onChange={(e) => setInlineRetGerekcesi(e.target.value)}
                                placeholder="Reddetme durumunda gerekçe yazınız veya Reddet butonundan pencereyi açınız..."
                                className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 py-2 text-sm text-zinc-900 transition-colors duration-150 focus:border-zinc-400 focus:bg-white focus:outline-none"
                              />
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={busyLeaveId === selectedLeave.izinId}
                                onClick={() => {
                                  if (inlineRetGerekcesi.trim()) {
                                    handleEvaluate(selectedLeave.izinId, false, inlineRetGerekcesi);
                                  } else {
                                    setAlert(null);
                                    setRejectModalId(selectedLeave.izinId);
                                    setRetGerekcesi("");
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-rose-300 hover:bg-rose-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <X size={15} strokeWidth={1.5} />
                                Reddet
                              </button>
                              <button
                                type="button"
                                disabled={busyLeaveId === selectedLeave.izinId}
                                onClick={() => handleEvaluate(selectedLeave.izinId, true)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-medium text-white shadow-sm transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-emerald-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <Check size={15} strokeWidth={1.5} />
                                {busyLeaveId === selectedLeave.izinId ? "Kaydediliyor..." : "Onayla"}
                              </button>
                            </div>
                          </div>
                        )}

                        {selectedLeave.durum === IzinDurumu.ONAYLANDI && (
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className="text-xs text-zinc-500">
                              Onaylı izin yalnızca yönetici / sistem yöneticisi yetkisiyle iptal edilebilir.
                            </span>
                            <button
                              type="button"
                              disabled={busyLeaveId === selectedLeave.izinId}
                              onClick={() => handleCancelLeave(selectedLeave.izinId)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-amber-300 hover:bg-amber-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <ShieldBan size={15} strokeWidth={1.5} />
                              {busyLeaveId === selectedLeave.izinId
                                ? "İptal ediliyor..."
                                : "Onaylı İzni İptal Et (IK-10)"}
                            </button>
                          </div>
                        )}

                        {selectedLeave.durum !== IzinDurumu.BEKLIYOR &&
                          selectedLeave.durum !== IzinDurumu.ONAYLANDI && (
                            <p className="text-right font-mono text-xs text-zinc-400">İşlem Tamamlandı</p>
                          )}
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        </section>
      )}

      {/* Ret Gerekcesi Modali (IK-09 — AlertBanner dahil) */}
      {rejectModalId !== null && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="rounded border border-zinc-200 bg-zinc-100/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-zinc-700">
                  IK-09
                </span>
                <h3 className="mt-2 text-base font-medium tracking-tight text-zinc-950">
                  İzin Talebini Reddet
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                  Kural IK-09 gereği izin talebi reddedilirken ret gerekçesi yazılması zorunludur.
                </p>
              </div>
              <button
                type="button"
                disabled={busyLeaveId === rejectModalId}
                onClick={() => setRejectModalId(null)}
                className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-50"
                aria-label="Kapat"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            <div className="mt-3">
              <AlertBanner alert={alert} onClose={() => setAlert(null)} />
            </div>

            <textarea
              rows={3}
              value={retGerekcesi}
              onChange={(e) => setRetGerekcesi(e.target.value)}
              placeholder="Ret gerekçesini yazınız..."
              className="mt-3 w-full rounded-xl border border-zinc-200 bg-zinc-50/50 p-3 text-sm text-zinc-900 transition-colors duration-150 focus:border-[#354FDE] focus:bg-white focus:outline-none"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyLeaveId === rejectModalId}
                onClick={() => setRejectModalId(null)}
                className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-50 active:scale-[0.98] disabled:opacity-50"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={busyLeaveId === rejectModalId}
                onClick={() => handleEvaluate(rejectModalId, false, retGerekcesi)}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-medium text-white transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-rose-700 active:scale-[0.98] disabled:opacity-50"
              >
                {busyLeaveId === rejectModalId ? "Kaydediliyor..." : "Reddi Onayla"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
