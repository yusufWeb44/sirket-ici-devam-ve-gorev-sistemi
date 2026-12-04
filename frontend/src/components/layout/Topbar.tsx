"use client";
// Youssef AYOUBI - 230404906 (Ust Bilgi Cubugu, Rol Rozeti ve Bildirim Paneli)
import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Bell, LogOut, Menu } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Rol } from "@/types/domain";

const ROL_ETIKETLERI: Record<Rol, string> = {
  CALISAN: "Çalışan",
  DEPARTMAN_YONETICISI: "Departman Yöneticisi",
  IK_HESAP_SORUMLUSU: "İK ve Hesap Sorumlusu",
  SISTEM_YONETICISI: "Sistem Yöneticisi",
};

interface TopbarProps {
  onMenuToggle?: () => void;
}

function getPageLabel(pathname: string, rol: Rol): string {
  switch (pathname) {
    case "/dashboard":
      return "Genel Bakış";
    case "/dashboard/attendance":
      return "Devam & Konum";
    case "/dashboard/leaves":
      return "İzin Yönetimi";
    case "/dashboard/tasks":
      return "Görev Panosu";
    case "/dashboard/admin-finance":
      if (rol === Rol.IK_HESAP_SORUMLUSU) return "Rapor & Mali Özet";
      if (rol === Rol.SISTEM_YONETICISI) return "Sistem & Onaylar";
      return "Rapor & Özetler";
    default:
      return "Kontrol Paneli";
  }
}

function getInitials(ad?: string, soyad?: string): string {
  const first = (ad ?? "").trim().charAt(0).toLocaleUpperCase("tr-TR");
  const last = (soyad ?? "").trim().charAt(0).toLocaleUpperCase("tr-TR");
  return `${first}${last}` || "KP";
}

export function Topbar({ onMenuToggle }: TopbarProps) {
  const pathname = usePathname();
  const { user, bildirimler, logout, markNotificationRead, refreshNotifications } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const notifContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!notifOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(event.target as Node)
      ) {
        setNotifOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [notifOpen]);

  if (!user) return null;

  const unreadCount = bildirimler.filter((b) => !b.okunduMu).length;
  const panelLabel = user.rol === Rol.CALISAN ? "Çalışan paneli" : "Yönetim paneli";
  const pageLabel = getPageLabel(pathname, user.rol);
  const initials = getInitials(user.ad, user.soyad);

  return (
    <header className="sticky top-0 z-20 flex h-[57px] items-center justify-between border-b border-[#E0E7F2] bg-white px-[25px]">
      <div className="flex min-w-0 items-center gap-3">
        {onMenuToggle && (
          <button
            type="button"
            onClick={onMenuToggle}
            aria-label="Navigasyon menüsünü aç"
            className="inline-flex h-[33px] w-[33px] shrink-0 items-center justify-center rounded-[7px] border border-[#E0E7F2] bg-white text-[#172347] transition-colors hover:bg-[#F5F7FC] md:hidden"
          >
            <Menu size={16} strokeWidth={1.5} />
          </button>
        )}

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[12px]">
          <span className="hidden truncate text-[#5B6B8C] sm:inline">{panelLabel}</span>
          <span className="hidden text-[#9FB0D1] sm:inline" aria-hidden="true">
            /
          </span>
          <span className="truncate font-semibold text-[#172347]">{pageLabel}</span>
        </nav>
      </div>

      <div ref={notifContainerRef} className="relative flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            setNotifOpen((prev) => {
              const next = !prev;
              if (next) {
                void refreshNotifications();
              }
              return next;
            });
          }}
          aria-label="Bildirimler"
          aria-expanded={notifOpen}
          className="relative inline-flex h-[33px] w-[33px] shrink-0 items-center justify-center rounded-[7px] border border-[#E0E7F2] bg-white text-[#172347] transition-all duration-150 hover:bg-[#F5F7FC] active:scale-[0.97]"
        >
          <Bell size={16} strokeWidth={1.5} />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#9B3041] px-1 text-[10px] font-semibold tabular-nums text-white">
              {unreadCount}
            </span>
          )}
        </button>

        {notifOpen && (
          <div className="absolute right-0 top-[44px] z-30 w-80 rounded-[11px] border border-[#E0E7F2] bg-white p-3 shadow-[0_8px_24px_-4px_rgba(23,35,71,0.12)]">
            <div className="mb-2 flex items-center justify-between border-b border-[#E0E7F2] pb-2">
              <span className="text-[12.5px] font-semibold text-[#172347]">Bildirimler</span>
              <span className="text-[11px] tabular-nums text-[#5B6B8C]">
                {unreadCount} okunmamış
              </span>
            </div>
            <div className="max-h-72 space-y-1.5 overflow-y-auto">
              {bildirimler.length === 0 ? (
                <p className="py-4 text-center text-[11.5px] text-[#5B6B8C]">
                  Henüz bildirim bulunmuyor.
                </p>
              ) : (
                bildirimler.map((b) => (
                  <button
                    key={b.bildirimId}
                    type="button"
                    onClick={() => !b.okunduMu && markNotificationRead(b.bildirimId)}
                    className={`w-full rounded-[7px] border p-2.5 text-left text-[11.5px] transition-colors ${
                      b.okunduMu
                        ? "border-[#E0E7F2] bg-[#F5F7FC] text-[#5B6B8C]"
                        : "border-[#C7D2FE] bg-[#EEF2FF]/60 text-[#172347] hover:bg-[#EEF2FF]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span className="truncate">{b.baslik}</span>
                      {!b.okunduMu && (
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#354FDE]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <p className="mt-1 leading-relaxed text-[#5B6B8C]">{b.mesaj}</p>
                    {b.olusturmaZamani && (
                      <p className="mt-1 text-[10px] tabular-nums text-[#8E9DBB]">
                        {new Date(b.olusturmaZamani).toLocaleString("tr-TR-u-nu-latn", { timeZone: "Europe/Istanbul" })}
                      </p>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <div className="hidden items-center gap-2.5 rounded-[7px] border border-[#E0E7F2] bg-[#F5F7FC] px-2.5 py-1 sm:flex">
          <div
            aria-hidden="true"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] bg-[#152347] text-[10.5px] font-semibold tracking-tight text-white"
          >
            {initials}
          </div>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[12px] font-semibold text-[#172347]">
              {user.ad} {user.soyad}
            </p>
            <p className="truncate text-[10.5px] text-[#5B6B8C]">
              {ROL_ETIKETLERI[user.rol]}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex min-h-[33px] shrink-0 items-center gap-1.5 rounded-[7px] border border-[#E0E7F2] bg-white px-3 text-[11.5px] font-medium text-[#172347] transition-all duration-150 hover:border-[#F2C7CF] hover:bg-[#FFEDF0] hover:text-[#9B3041] active:scale-[0.97]"
        >
          <LogOut size={15} strokeWidth={1.5} />
          <span className="hidden sm:inline">Oturumu kapat</span>
        </button>
      </div>
    </header>
  );
}
