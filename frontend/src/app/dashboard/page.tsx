"use client";
// Ahmad Alamin - 230404933 (Rol Tabanli Genel Bakis ve Sifre Guncelleme - UC-01, IK-01, IK-02)
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import {
  ArrowRight,
  Award,
  CalendarDays,
  CheckSquare,
  Clock,
  KeyRound,
  ShieldAlert,
} from "lucide-react";
import { AlertBanner } from "@/components/common/AlertBanner";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, toAlertError } from "@/services/api";
import {
  AlertState,
  DevamKaydi,
  Gorev,
  GorevDurumu,
  IzinDurumu,
  IzinTalebi,
  Kullanici,
  Rol,
} from "@/types/domain";

interface OverviewResponse {
  success: boolean;
  sunucuTarihi: string;
  bugunkuKayit: DevamKaydi | null;
  ozet: {
    kendiGorevSayisi: number;
    bekleyenKendiIzinSayisi: number;
    okunmamisBildirimSayisi: number;
    bekleyenYoneticiIzinSayisi: number;
    incelemeBekleyenGorevSayisi: number;
    bekleyenDuzeltmeSayisi: number;
    bekleyenErkenGirisSayisi: number;
    kilitliOzetSayisi: number;
  };
}

export default function DashboardOverviewPage() {
  const { user, refreshNotifications } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [tasks, setTasks] = useState<Gorev[]>([]);
  const [teamUsers, setTeamUsers] = useState<Kullanici[]>([]);
  const [myLeaves, setMyLeaves] = useState<IzinTalebi[]>([]);
  const [teamPendingLeaves, setTeamPendingLeaves] = useState<IzinTalebi[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<DevamKaydi[]>([]);
  const [eskiSifre, setEskiSifre] = useState("");
  const [yeniSifre, setYeniSifre] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [alert, setAlert] = useState<AlertState | null>(null);

  const isEmployee = user?.rol === Rol.CALISAN;
  const isManagerOrAdmin =
    user?.rol === Rol.DEPARTMAN_YONETICISI || user?.rol === Rol.SISTEM_YONETICISI;

  useEffect(() => {
    if (!user) return;
    let active = true;

    const tasksPromise = apiRequest<{
      success: boolean;
      gorevler: Gorev[];
      calisanlar: Kullanici[];
    }>("/tasks");
    const myLeavesPromise = apiRequest<{ success: boolean; izinler: IzinTalebi[] }>("/leaves/my");
    const attendancePromise = apiRequest<{ success: boolean; kayitlar: DevamKaydi[] }>(
      "/attendance/my"
    );
    const pendingLeavesPromise = isManagerOrAdmin
      ? apiRequest<{ success: boolean; izinler: IzinTalebi[] }>("/leaves/pending")
      : Promise.resolve({ success: true, izinler: [] as IzinTalebi[] });

    Promise.all([
      apiRequest<OverviewResponse>("/admin-finance/overview"),
      tasksPromise,
      myLeavesPromise,
      attendancePromise,
      pendingLeavesPromise,
    ])
      .then(([overviewRes, tasksRes, myLeavesRes, attendanceRes, pendingRes]) => {
        if (!active) return;
        setData(overviewRes);
        setTasks(tasksRes.gorevler || []);
        setTeamUsers(tasksRes.calisanlar || []);
        setMyLeaves(myLeavesRes.izinler || []);
        setAttendanceRecords(attendanceRes.kayitlar || []);
        setTeamPendingLeaves(pendingRes.izinler || []);
      })
      .catch((err) => {
        if (active) setAlert(toAlertError(err));
      });

    return () => {
      active = false;
    };
  }, [isManagerOrAdmin, user]);

  useGSAP(
    () => {
      gsap.from(".bento-reveal", {
        y: 12,
        autoAlpha: 0,
        duration: 0.5,
        stagger: 0.05,
        ease: "expo.out",
        clearProps: "transform",
      });
    },
    { scope: containerRef }
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash === "#sifre-guncelle") {
      const card = document.getElementById("sifre-guncelle");
      card?.scrollIntoView({ behavior: "smooth", block: "center" });
      const rafId = requestAnimationFrame(() => {
        document.getElementById("mevcut-sifre-input")?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(rafId);
    }
  }, []);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/auth/password", {
        method: "PUT",
        body: JSON.stringify({ eskiSifre, yeniSifre }),
      });
      setAlert({ type: "success", rule: "UC-01", message: res.message });
      setEskiSifre("");
      setYeniSifre("");
      await refreshNotifications();
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) return null;

  const activeTasks = tasks
    .filter((t) => t.durum !== GorevDurumu.TAMAMLANDI)
    .slice(0, 5);
  const displayedTasks = activeTasks.length > 0 ? activeTasks : tasks.slice(0, 5);

  const currentMonthPrefix = data?.sunucuTarihi ? data.sunucuTarihi.slice(0, 7) : "";
  const monthlyRecords = currentMonthPrefix
    ? attendanceRecords.filter((k) => k.tarih.slice(0, 7) === currentMonthPrefix)
    : attendanceRecords;
  const monthlyGreenPoints = monthlyRecords.reduce(
    (sum, k) => sum + (k.kesinlesenYesilPuan || 0),
    0
  );
  const monthlyRedPoints = monthlyRecords.reduce((sum, k) => sum + (k.kirmiziPuan || 0), 0);

  const visiblePendingTeamLeaves = teamPendingLeaves
    .filter((l) => l.durum === IzinDurumu.BEKLIYOR && l.calisanId !== user.kullaniciId)
    .slice(0, 4);
  const recentMyLeaves = myLeaves.slice(0, 4);

  const activeDeptEmployees = teamUsers.filter(
    (u) => u.aktifMi && (!user.departmanId || u.departmanId === user.departmanId)
  ).length;
  const activeCompanyEmployees = teamUsers.filter((u) => u.aktifMi).length;

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Header */}
      <div className="bento-reveal flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[27px] font-semibold leading-tight tracking-[-0.02em] text-[#172347]">
            {isEmployee ? `Merhaba, ${user.ad} ${user.soyad}` : "Yönetim Özeti"}
          </h1>
          <p className="mt-1 text-[12px] text-[#5B6B8C]">
            {!isEmployee && (
              <span className="font-medium text-[#172347]">
                {user.ad} {user.soyad} • {user.departman?.departmanAdi ?? "Merkez"} •{" "}
              </span>
            )}
            Sunucu Tarihi (Europe/Istanbul):{" "}
            <span className="font-semibold tabular-nums text-[#172347]">
              {data?.sunucuTarihi ?? "-"}
            </span>{" "}
            • Ofiste
          </p>
        </div>

        <Link
          href="/dashboard/attendance"
          className="inline-flex min-h-[33px] items-center gap-1.5 rounded-[7px] bg-[#354FDE] px-3.5 text-[11.5px] font-medium text-white transition-all duration-150 hover:bg-[#2940C4] active:scale-[0.98]"
        >
          <Clock size={14} strokeWidth={1.5} />
          <span>Ofiste Giriş / Çıkış</span>
        </Link>
      </div>

      <AlertBanner alert={alert} onClose={() => setAlert(null)} />

      {/* Top 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/dashboard/attendance"
          className="bento-reveal group rounded-[11px] border border-[#E0E7F2] bg-white p-4 transition-colors duration-150 hover:border-[#354FDE]/45"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#5B6B8C]">
              Bugünkü Devam
            </span>
            <Clock
              size={16}
              strokeWidth={1.5}
              className="text-[#354FDE] transition-transform duration-150 group-hover:scale-105"
            />
          </div>
          <div className="mt-3">
            {data?.bugunkuKayit ? (
              <div className="space-y-1.5">
                <StatusBadge value={data.bugunkuKayit.durum} />
                <p className="text-[11px] text-[#5B6B8C]">
                  {data.bugunkuKayit.cikisZamani
                    ? "Ofiste giriş ve çıkış tamamlandı"
                    : "Ofiste aktif mesai • Çıkış bekleniyor"}
                </p>
              </div>
            ) : (
              <div>
                <p className="text-[14px] font-semibold text-[#172347]">Henüz giriş yapılmadı</p>
                <p className="mt-1 text-[11px] text-[#5B6B8C]">
                  Ofis konum doğrulaması ile giriş yapın
                </p>
              </div>
            )}
          </div>
        </Link>

        <Link
          href="/dashboard/tasks"
          className="bento-reveal group rounded-[11px] border border-[#E0E7F2] bg-white p-4 transition-colors duration-150 hover:border-[#354FDE]/45"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#5B6B8C]">
              Aktif Görevler
            </span>
            <CheckSquare size={16} strokeWidth={1.5} className="text-[#354FDE]" />
          </div>
          <p className="mt-2.5 text-[24px] font-semibold leading-none tabular-nums text-[#172347]">
            {data?.ozet.kendiGorevSayisi ?? 0}
          </p>
          <p className="mt-2 text-[11px] text-[#5B6B8C]">
            {isEmployee
              ? `Toplam görüntülenen görev: ${tasks.length}`
              : `İncelemem gereken: ${data?.ozet.incelemeBekleyenGorevSayisi ?? 0}`}
          </p>
        </Link>

        <Link
          href="/dashboard/leaves"
          className="bento-reveal group rounded-[11px] border border-[#E0E7F2] bg-white p-4 transition-colors duration-150 hover:border-[#354FDE]/45"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#5B6B8C]">
              {isManagerOrAdmin ? "Onay Bekleyen İzinler" : "Bekleyen İzinlerim"}
            </span>
            <CalendarDays size={16} strokeWidth={1.5} className="text-[#855000]" />
          </div>
          <p className="mt-2.5 text-[24px] font-semibold leading-none tabular-nums text-[#172347]">
            {isManagerOrAdmin
              ? data?.ozet.bekleyenYoneticiIzinSayisi ?? 0
              : data?.ozet.bekleyenKendiIzinSayisi ?? 0}
          </p>
          <p className="mt-2 text-[11px] text-[#5B6B8C]">
            {isManagerOrAdmin
              ? `Kişisel bekleyen talebiniz: ${data?.ozet.bekleyenKendiIzinSayisi ?? 0}`
              : `Toplam kişisel izin kaydı: ${myLeaves.length}`}
          </p>
        </Link>

        <Link
          href="/dashboard/admin-finance"
          className="bento-reveal group rounded-[11px] border border-[#E0E7F2] bg-white p-4 transition-colors duration-150 hover:border-[#354FDE]/45"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#5B6B8C]">
              {isEmployee
                ? "Aylık Puan Durumu"
                : user.rol === Rol.SISTEM_YONETICISI
                  ? "Bekleyen Admin Onayları"
                  : user.rol === Rol.IK_HESAP_SORUMLUSU
                    ? "Kilitli Mali Özet"
                    : "Departman Özeti"}
            </span>
            {isEmployee ? (
              <Award size={16} strokeWidth={1.5} className="text-[#126348]" />
            ) : (
              <ShieldAlert size={16} strokeWidth={1.5} className="text-[#126348]" />
            )}
          </div>

          {isEmployee ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-[#E7F7EE] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#126348]">
                {monthlyGreenPoints} Yeşil
              </span>
              <span className="inline-flex items-center rounded-full bg-[#FFEDF0] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#9B3041]">
                {monthlyRedPoints} Kırmızı
              </span>
            </div>
          ) : (
            <p className="mt-2.5 text-[24px] font-semibold leading-none tabular-nums text-[#172347]">
              {user.rol === Rol.SISTEM_YONETICISI
                ? (data?.ozet.bekleyenDuzeltmeSayisi ?? 0) +
                  (data?.ozet.bekleyenErkenGirisSayisi ?? 0)
                : user.rol === Rol.IK_HESAP_SORUMLUSU
                  ? data?.ozet.kilitliOzetSayisi ?? 0
                  : activeDeptEmployees}
            </p>
          )}

          <p className="mt-2 text-[11px] text-[#5B6B8C]">
            {isEmployee
              ? `Okunmamış bildirim: ${data?.ozet.okunmamisBildirimSayisi ?? 0}`
              : user.rol === Rol.SISTEM_YONETICISI
                ? `Düzeltme: ${data?.ozet.bekleyenDuzeltmeSayisi ?? 0} • Erken giriş: ${data?.ozet.bekleyenErkenGirisSayisi ?? 0}`
                : user.rol === Rol.IK_HESAP_SORUMLUSU
                  ? `Aktif şirket personeli: ${activeCompanyEmployees}`
                  : `Aktif departman personeli • ${user.departman?.departmanAdi ?? "Departman"}`}
          </p>
        </Link>
      </div>

      {/* 2-Column Bento Grid: Active Tasks Left, Leaves & Quick Actions Right */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Left Bento Column: Active / Upcoming Tasks Table */}
        <section className="bento-reveal rounded-[11px] border border-[#E0E7F2] bg-white p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between border-b border-[#E0E7F2] pb-3">
            <div>
              <h3 className="text-[15px] font-semibold text-[#172347]">
                {isEmployee ? "Aktif ve Yaklaşan Görevlerim" : "Departman / İnceleme Görevleri"}
              </h3>
              <p className="mt-0.5 text-[11px] text-[#5B6B8C]">
                IK-11 & IK-12 kurallarına tabi güncel görev akışı
              </p>
            </div>
            <Link
              href="/dashboard/tasks"
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#354FDE] hover:text-[#2940C4]"
            >
              <span>Görev Panosu</span>
              <ArrowRight size={13} strokeWidth={1.5} />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[#E0E7F2] bg-[#F8FAFE]">
                  <th className="px-3 py-2 text-[11px] font-semibold text-[#5B6B8C]">Görev</th>
                  <th className="px-3 py-2 text-[11px] font-semibold text-[#5B6B8C]">
                    {isEmployee ? "Departman" : "Atanan"}
                  </th>
                  <th className="px-3 py-2 text-[11px] font-semibold text-[#5B6B8C]">Öncelik</th>
                  <th className="px-3 py-2 text-[11px] font-semibold text-[#5B6B8C]">Son Teslim</th>
                  <th className="px-3 py-2 text-[11px] font-semibold text-[#5B6B8C]">Durum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E0E7F2]/70">
                {displayedTasks.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[12px] text-[#5B6B8C]">
                      Aktif veya yaklaşan görev kaydı bulunmuyor.
                    </td>
                  </tr>
                ) : (
                  displayedTasks.map((gorev) => (
                    <tr key={gorev.gorevId} className="hover:bg-[#F5F7FC]/70">
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-[#172347]">{gorev.baslik}</p>
                        <p className="line-clamp-1 text-[11px] text-[#5B6B8C]">{gorev.aciklama}</p>
                      </td>
                      <td className="px-3 py-2.5 text-[11.5px] text-[#5B6B8C]">
                        {isEmployee
                          ? gorev.hedefDepartman?.departmanAdi ?? "-"
                          : gorev.atananCalisan
                            ? `${gorev.atananCalisan.ad} ${gorev.atananCalisan.soyad}`
                            : "Atanmadı"}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge value={gorev.oncelik} />
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-[11.5px] text-[#5B6B8C]">
                        {gorev.sonTeslimTarihi.slice(0, 10)}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge value={gorev.durum} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right Bento Column: Leaves Queue + Quick Navigation */}
        <div className="space-y-3 lg:col-span-5">
          <section className="bento-reveal rounded-[11px] border border-[#E0E7F2] bg-white p-5">
            <div className="mb-3 flex items-center justify-between border-b border-[#E0E7F2] pb-3">
              <div>
                <h3 className="text-[15px] font-semibold text-[#172347]">
                  {isManagerOrAdmin ? "Onay Bekleyen İzinler" : "Son İzin Taleplerim"}
                </h3>
                <p className="mt-0.5 text-[11px] text-[#5B6B8C]">
                  {isManagerOrAdmin
                    ? "IK-09 hiyerarşi kuralına göre onayınıza açık talepler"
                    : "Kişisel tam gün izin talepleri (IK-08 / IK-10)"}
                </p>
              </div>
              <Link
                href="/dashboard/leaves"
                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#354FDE] hover:text-[#2940C4]"
              >
                <span>Tümü</span>
                <ArrowRight size={13} strokeWidth={1.5} />
              </Link>
            </div>

            {isManagerOrAdmin ? (
              visiblePendingTeamLeaves.length === 0 ? (
                <p className="py-4 text-center text-[12px] text-[#5B6B8C]">
                  Onay bekleyen ekip izin talebi bulunmuyor.
                </p>
              ) : (
                <div className="space-y-2">
                  {visiblePendingTeamLeaves.map((izin) => (
                    <div
                      key={izin.izinId}
                      className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E0E7F2] bg-[#F5F7FC] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-semibold text-[#172347]">
                          {izin.calisan?.ad} {izin.calisan?.soyad}
                        </p>
                        <p className="tabular-nums text-[11px] text-[#5B6B8C]">
                          {izin.baslangicTarihi.slice(0, 10)} → {izin.bitisTarihi.slice(0, 10)} •{" "}
                          {izin.izinTuru}
                        </p>
                      </div>
                      <StatusBadge value={izin.durum} />
                    </div>
                  ))}
                </div>
              )
            ) : recentMyLeaves.length === 0 ? (
              <p className="py-4 text-center text-[12px] text-[#5B6B8C]">
                Henüz kişisel izin talebiniz bulunmuyor.
              </p>
            ) : (
              <div className="space-y-2">
                {recentMyLeaves.map((izin) => (
                  <div
                    key={izin.izinId}
                    className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E0E7F2] bg-[#F5F7FC] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="tabular-nums text-[12px] font-semibold text-[#172347]">
                        {izin.baslangicTarihi.slice(0, 10)} → {izin.bitisTarihi.slice(0, 10)}
                      </p>
                      <p className="truncate text-[11px] text-[#5B6B8C]">
                        {izin.izinTuru}
                        {izin.aciklama ? ` • ${izin.aciklama}` : ""}
                      </p>
                    </div>
                    <StatusBadge value={izin.durum} />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bento-reveal rounded-[11px] border border-[#E0E7F2] bg-white p-5">
            <h3 className="text-[15px] font-semibold text-[#172347]">Hızlı Erişim & Profil (IK-02)</h3>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-[12px]">
              <div>
                <dt className="text-[11px] text-[#5B6B8C]">Kullanıcı Adı</dt>
                <dd className="font-semibold text-[#172347]">@{user.kullaniciAdi}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5B6B8C]">Departman</dt>
                <dd className="font-semibold text-[#172347]">
                  {user.departman?.departmanAdi ?? "-"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5B6B8C]">E-Posta</dt>
                <dd className="truncate font-semibold text-[#172347]">{user.eposta}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5B6B8C]">Temel Ücret (Örnek)</dt>
                <dd className="font-semibold tabular-nums text-[#172347]">
                  {user.temelUcret.toLocaleString("tr-TR-u-nu-latn")} TL
                </dd>
              </div>
            </dl>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#E0E7F2] pt-3">
              <Link
                href="/dashboard/attendance"
                className="flex items-center justify-between rounded-[7px] border border-[#E0E7F2] bg-[#F5F7FC] px-3 py-2 text-[11.5px] font-medium text-[#172347] transition-colors hover:border-[#354FDE]/40 hover:bg-[#EEF2FF]"
              >
                <span>Devam & Konum</span>
                <ArrowRight size={13} strokeWidth={1.5} className="text-[#354FDE]" />
              </Link>
              <Link
                href="/dashboard/admin-finance"
                className="flex items-center justify-between rounded-[7px] border border-[#E0E7F2] bg-[#F5F7FC] px-3 py-2 text-[11.5px] font-medium text-[#172347] transition-colors hover:border-[#354FDE]/40 hover:bg-[#EEF2FF]"
              >
                <span>
                  {user.rol === Rol.IK_HESAP_SORUMLUSU
                    ? "Mali Özetler"
                    : user.rol === Rol.SISTEM_YONETICISI
                      ? "Sistem Onayları"
                      : "Raporlar"}
                </span>
                <ArrowRight size={13} strokeWidth={1.5} className="text-[#354FDE]" />
              </Link>
            </div>
          </section>
        </div>
      </div>

      {/* Password Update Card (UC-01 Preserved) */}
      <form
        id="sifre-guncelle"
        onSubmit={handlePasswordChange}
        className="bento-reveal rounded-[11px] border border-[#E0E7F2] bg-white p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound size={16} strokeWidth={1.5} className="text-[#354FDE]" />
            <h3 className="text-[15px] font-semibold text-[#172347]">Şifre Güncelle (UC-01)</h3>
          </div>
          <span className="text-[11px] text-[#5B6B8C]">En az 6 karakter uzunluğunda olmalıdır</span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            id="mevcut-sifre-input"
            type="password"
            value={eskiSifre}
            onChange={(e) => setEskiSifre(e.target.value)}
            placeholder="Mevcut şifre"
            required
            className="h-[36px] rounded-[7px] border border-[#E0E7F2] px-3 text-[12px] text-[#172347] focus:border-[#354FDE] focus:outline-none"
          />
          <input
            type="password"
            value={yeniSifre}
            onChange={(e) => setYeniSifre(e.target.value)}
            placeholder="Yeni şifre (en az 6 karakter)"
            required
            className="h-[36px] rounded-[7px] border border-[#E0E7F2] px-3 text-[12px] text-[#172347] focus:border-[#354FDE] focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[33px] items-center justify-center rounded-[7px] bg-[#354FDE] px-4 text-[11.5px] font-medium text-white transition-all duration-150 hover:bg-[#2940C4] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Güncelleniyor..." : "Şifreyi Güncelle"}
          </button>
        </div>
      </form>
    </div>
  );
}
