"use client";
// Ahmad Alamin - 230404933 (Rol Tabanli Genel Bakis ve Sifre Guncelleme - UC-01, IK-01, IK-02)
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, CheckSquare, Clock, KeyRound, ShieldAlert } from "lucide-react";
import { AlertBanner } from "@/components/common/AlertBanner";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, toAlertError } from "@/services/api";
import { AlertState, DevamKaydi, Rol } from "@/types/domain";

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
  const { user } = useAuth();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [eskiSifre, setEskiSifre] = useState("");
  const [yeniSifre, setYeniSifre] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [alert, setAlert] = useState<AlertState | null>(null);

  useEffect(() => {
    apiRequest<OverviewResponse>("/admin-finance/overview")
      .then(setData)
      .catch((err) => setAlert(toAlertError(err)));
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
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Hoş Geldiniz, {user.ad} {user.soyad}</h2>
          <p className="text-sm text-slate-500">
            Sunucu Tarihi (Europe/Istanbul): <span className="font-semibold text-slate-700">{data?.sunucuTarihi ?? "-"}</span>
          </p>
        </div>
      </div>

      <AlertBanner alert={alert} onClose={() => setAlert(null)} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/dashboard/attendance"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-600"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Bugünkü Devam</span>
            <Clock className="h-5 w-5 text-brand-700" />
          </div>
          <div className="mt-3">
            {data?.bugunkuKayit ? (
              <div className="space-y-1">
                <StatusBadge value={data.bugunkuKayit.durum} />
                <p className="text-xs text-slate-500">
                  {data.bugunkuKayit.cikisZamani ? "Giriş ve çıkış tamamlandı" : "Çıkış bekleniyor"}
                </p>
              </div>
            ) : (
              <p className="text-sm font-semibold text-slate-700">Henüz giriş yapılmadı</p>
            )}
          </div>
        </Link>

        <Link
          href="/dashboard/tasks"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-600"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Aktif Görevlerim</span>
            <CheckSquare className="h-5 w-5 text-indigo-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">{data?.ozet.kendiGorevSayisi ?? 0}</p>
          <p className="text-xs text-slate-500">
            İncelemem gereken: {data?.ozet.incelemeBekleyenGorevSayisi ?? 0}
          </p>
        </Link>

        <Link
          href="/dashboard/leaves"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-600"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">İzin Taleplerim</span>
            <CalendarDays className="h-5 w-5 text-amber-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">{data?.ozet.bekleyenKendiIzinSayisi ?? 0}</p>
          <p className="text-xs text-slate-500">Bekleyen kişisel talep sayısı</p>
        </Link>

        <Link
          href="/dashboard/admin-finance"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-600"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">
              {user.rol === Rol.SISTEM_YONETICISI
                ? "Bekleyen Admin Onayları"
                : user.rol === Rol.IK_HESAP_SORUMLUSU
                  ? "Kilitli Mali Özet"
                  : user.rol === Rol.DEPARTMAN_YONETICISI
                    ? "Onay Bekleyen İzinler"
                    : "Okunmamış Bildirim"}
            </span>
            <ShieldAlert className="h-5 w-5 text-emerald-700" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {user.rol === Rol.SISTEM_YONETICISI
              ? (data?.ozet.bekleyenDuzeltmeSayisi ?? 0) + (data?.ozet.bekleyenErkenGirisSayisi ?? 0)
              : user.rol === Rol.IK_HESAP_SORUMLUSU
                ? data?.ozet.kilitliOzetSayisi ?? 0
                : user.rol === Rol.DEPARTMAN_YONETICISI
                  ? data?.ozet.bekleyenYoneticiIzinSayisi ?? 0
                  : data?.ozet.okunmamisBildirimSayisi ?? 0}
          </p>
          <p className="text-xs text-slate-500">Detaylar için tıklayın</p>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-800">Profil Bilgilerim (IK-02)</h3>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Kullanıcı Adı</dt>
              <dd className="font-medium text-slate-800">@{user.kullaniciAdi}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">E-Posta</dt>
              <dd className="font-medium text-slate-800">{user.eposta}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Departman</dt>
              <dd className="font-medium text-slate-800">{user.departman?.departmanAdi ?? "-"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Temel Ücret (Örnek)</dt>
              <dd className="font-medium text-slate-800">{user.temelUcret.toLocaleString("tr-TR")} TL</dd>
            </div>
          </dl>
        </div>

        <form onSubmit={handlePasswordChange} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-brand-700" />
            <h3 className="text-base font-semibold text-slate-800">Şifre Güncelle (UC-01)</h3>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="password"
              value={eskiSifre}
              onChange={(e) => setEskiSifre(e.target.value)}
              placeholder="Mevcut şifre"
              required
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
            />
            <input
              type="password"
              value={yeniSifre}
              onChange={(e) => setYeniSifre(e.target.value)}
              placeholder="Yeni şifre (en az 6 karakter)"
              required
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="mt-3 rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
          >
            {submitting ? "Güncelleniyor..." : "Şifreyi Güncelle"}
          </button>
        </form>
      </div>
    </div>
  );
}
