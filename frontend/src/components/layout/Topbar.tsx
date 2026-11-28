"use client";
// Youssef AYOUBI - 230404906 (Ust Bilgi Cubugu, Rol Rozeti ve Bildirim Paneli)
import React, { useState } from "react";
import { Bell, LogOut, UserCircle2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Rol } from "@/types/domain";

const ROL_ETIKETLERI: Record<Rol, string> = {
  CALISAN: "Çalışan",
  DEPARTMAN_YONETICISI: "Departman Yöneticisi",
  IK_HESAP_SORUMLUSU: "İK ve Hesap Sorumlusu",
  SISTEM_YONETICISI: "Sistem Yöneticisi",
};

export function Topbar() {
  const { user, bildirimler, logout, markNotificationRead } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);

  if (!user) return null;

  const unreadCount = bildirimler.filter((b) => !b.okunduMu).length;

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
      <div>
        <h1 className="text-base font-semibold text-slate-800 sm:text-lg">
          Şirket İçi Devam Takibi ve Görev Yönetimi
        </h1>
        <p className="text-xs text-slate-500">
          {user.departman?.departmanAdi || "Merkez"} • {user.unvan || ROL_ETIKETLERI[user.rol]}
        </p>
      </div>

      <div className="relative flex items-center gap-3">
        <button
          type="button"
          onClick={() => setNotifOpen((o) => !o)}
          className="relative rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          aria-label="Bildirimler"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
              {unreadCount}
            </span>
          )}
        </button>

        {notifOpen && (
          <div className="absolute right-0 top-12 z-30 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
            <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-sm font-semibold text-slate-800">Bildirimler</span>
              <span className="text-xs text-slate-500">{unreadCount} okunmamış</span>
            </div>
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {bildirimler.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">Henüz bildirim bulunmuyor.</p>
              ) : (
                bildirimler.map((b) => (
                  <div
                    key={b.bildirimId}
                    onClick={() => !b.okunduMu && markNotificationRead(b.bildirimId)}
                    className={`cursor-pointer rounded-xl border p-2.5 text-xs transition ${
                      b.okunduMu
                        ? "border-slate-100 bg-slate-50 text-slate-600"
                        : "border-sky-200 bg-sky-50/70 text-slate-900"
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span>{b.baslik}</span>
                      {!b.okunduMu && <span className="h-2 w-2 rounded-full bg-sky-600" />}
                    </div>
                    <p className="mt-1 text-slate-600">{b.mesaj}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 sm:flex">
          <UserCircle2 className="h-5 w-5 text-brand-700" />
          <div className="text-xs">
            <p className="font-semibold text-slate-800">
              {user.ad} {user.soyad}
            </p>
            <p className="text-[11px] font-medium text-brand-700">{ROL_ETIKETLERI[user.rol]}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">Çıkış</span>
        </button>
      </div>
    </header>
  );
}
