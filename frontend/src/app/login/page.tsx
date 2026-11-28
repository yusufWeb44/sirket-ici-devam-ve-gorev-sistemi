"use client";
// Ahmad Alamin - 230404933 (UC-01 Oturum Acma Ekrani ve Demo Rol Hizli Girisleri - IK-01)
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, KeyRound, Lock, User } from "lucide-react";
import { AlertBanner } from "@/components/common/AlertBanner";
import { useAuth } from "@/context/AuthContext";
import { toAlertError } from "@/services/api";
import { AlertState } from "@/types/domain";

const DEMO_HESAPLAR = [
  { label: "Çalışan (Adnan)", username: "calisan", role: "CALISAN" },
  { label: "Departman Yöneticisi (Ahmad)", username: "yonetici", role: "DEPARTMAN_YONETICISI" },
  { label: "İK ve Hesap Sorumlusu (Mohamad)", username: "ik", role: "IK_HESAP_SORUMLUSU" },
  { label: "Sistem Yöneticisi (Yusuf)", username: "admin", role: "SISTEM_YONETICISI" },
  { label: "Pasif Hesap Testi (IK-01)", username: "pasif_calisan", role: "PASIF" },
];

export default function LoginPage() {
  const router = useRouter();
  const { user, login } = useAuth();
  const [kullaniciAdi, setKullaniciAdi] = useState("");
  const [sifre, setSifre] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [alert, setAlert] = useState<AlertState | null>(null);

  useEffect(() => {
    if (user) {
      router.replace("/dashboard");
    }
  }, [user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    setSubmitting(true);
    try {
      await login(kullaniciAdi, sifre);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (username: string) => {
    setKullaniciAdi(username);
    setSifre("123456");
    setAlert(null);
    setSubmitting(true);
    try {
      await login(username, "123456");
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-900 via-brand-800 to-slate-900 p-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-2xl">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-700 text-white shadow">
            <Building2 className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Şirket İçi Devam ve Görev Sistemi</h1>
          <p className="mt-1 text-sm text-slate-500">UC-01 • Kullanıcı Girişi (IK-01 Aktiflik Kontrolü)</p>
        </div>

        <AlertBanner alert={alert} onClose={() => setAlert(null)} />

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Kullanıcı Adı
            </label>
            <div className="relative">
              <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={kullaniciAdi}
                onChange={(e) => setKullaniciAdi(e.target.value)}
                placeholder="ornek: calisan"
                required
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Şifre
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                value={sifre}
                onChange={(e) => setSifre(e.target.value)}
                placeholder="••••••"
                required
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-brand-700 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-brand-800 disabled:opacity-60"
          >
            {submitting ? "Giriş yapılıyor..." : "Oturum Aç"}
          </button>
        </form>

        <div className="border-t border-slate-200 pt-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <KeyRound className="h-3.5 w-3.5" />
            <span>Hızlı Demo Rol Girişi (Şifre: 123456)</span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {DEMO_HESAPLAR.map((hesap) => (
              <button
                key={hesap.username}
                type="button"
                disabled={submitting}
                onClick={() => quickLogin(hesap.username)}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                  hesap.role === "PASIF"
                    ? "border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-brand-600 hover:bg-brand-50"
                }`}
              >
                <span>{hesap.label}</span>
                <span className="font-mono text-[11px] opacity-75">@{hesap.username}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
