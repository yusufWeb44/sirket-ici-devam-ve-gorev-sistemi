"use client";
// Youssef AYOUBI - 230404906 (Rol Tabanli Yan Menu Bileseni - IK-02)
import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  CalendarDays,
  CheckSquare,
  Clock,
  LayoutDashboard,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Rol } from "@/types/domain";

interface SidebarProps {
  mobileOpen?: boolean;
  onClose?: () => void;
}

export function Sidebar({ mobileOpen = false, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();

  if (!user) return null;

  const isEmployee = user.rol === Rol.CALISAN;
  const sectionLabel = isEmployee ? "ÇALIŞAN PANELİ" : "YÖNETİM PANELİ";

  const menuItems = [
    {
      href: "/dashboard",
      label: "Genel Bakış",
      icon: LayoutDashboard,
      roles: [Rol.CALISAN, Rol.DEPARTMAN_YONETICISI, Rol.IK_HESAP_SORUMLUSU, Rol.SISTEM_YONETICISI],
    },
    {
      href: "/dashboard/attendance",
      label: "Devam & Konum",
      icon: Clock,
      roles: [Rol.CALISAN, Rol.DEPARTMAN_YONETICISI, Rol.IK_HESAP_SORUMLUSU, Rol.SISTEM_YONETICISI],
    },
    {
      href: "/dashboard/leaves",
      label: "İzin Yönetimi",
      icon: CalendarDays,
      roles: [Rol.CALISAN, Rol.DEPARTMAN_YONETICISI, Rol.IK_HESAP_SORUMLUSU, Rol.SISTEM_YONETICISI],
    },
    {
      href: "/dashboard/tasks",
      label: "Görev Panosu",
      icon: CheckSquare,
      roles: [Rol.CALISAN, Rol.DEPARTMAN_YONETICISI, Rol.IK_HESAP_SORUMLUSU, Rol.SISTEM_YONETICISI],
    },
    {
      href: "/dashboard/admin-finance",
      label:
        user.rol === Rol.IK_HESAP_SORUMLUSU
          ? "Rapor & Mali Özet"
          : user.rol === Rol.SISTEM_YONETICISI
            ? "Sistem & Onaylar"
            : "Rapor & Özetler",
      icon: ShieldCheck,
      roles: [Rol.CALISAN, Rol.DEPARTMAN_YONETICISI, Rol.IK_HESAP_SORUMLUSU, Rol.SISTEM_YONETICISI],
    },
  ];

  const gorunenOgeler = menuItems.filter((item) => item.roles.includes(user.rol));

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#152347]/45 backdrop-blur-[1px] md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Ana gezinme menüsü"
        className={`fixed inset-y-0 left-0 z-50 flex w-[222px] shrink-0 flex-col bg-[#152347] text-white transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] md:sticky md:top-0 md:z-auto md:h-screen md:translate-x-0 ${
          mobileOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/[0.09] px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-[#354FDE] text-white shadow-sm">
              <Building2 size={16} strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-semibold leading-tight text-white">
                Şirket Portalı
              </p>
              <p className="truncate text-[10.5px] leading-tight text-[#9FB0D1]">
                Devam ve görev yönetimi
              </p>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Menüyü kapat"
              className="rounded-[7px] p-1 text-[#9FB0D1] transition-colors hover:bg-white/[0.08] hover:text-white md:hidden"
            >
              <X size={16} strokeWidth={1.5} />
            </button>
          )}
        </div>

        <div className="px-4 pb-1.5 pt-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#7E90B8]">
            {sectionLabel}
          </p>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-4">
          {gorunenOgeler.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center gap-2.5 rounded-[7px] px-3 py-2 text-[12px] font-medium transition-all duration-150 ${
                  active
                    ? "bg-[#354FDE] text-white shadow-[0_1px_2px_rgba(0,0,0,0.2)]"
                    : "text-[#CBD5EB] hover:bg-white/[0.07] hover:text-white"
                }`}
              >
                <Icon
                  size={16}
                  strokeWidth={1.5}
                  className={`shrink-0 transition-colors ${
                    active ? "text-white" : "text-[#9FB0D1] group-hover:text-white"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/[0.09] px-4 py-3 text-[11px]">
          <p className="font-medium text-white/90">Saat dilimi: Europe / İstanbul</p>
          <p className="mt-0.5 text-[10.5px] text-[#7E90B8]">Tek Şirket • Tek Lokasyon</p>
        </div>
      </aside>
    </>
  );
}
