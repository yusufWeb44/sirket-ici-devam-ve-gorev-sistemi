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
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Rol } from "@/types/domain";

export function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuth();

  if (!user) return null;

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
    <aside className="flex w-full flex-col border-b border-slate-200 bg-brand-800 text-slate-100 md:min-h-screen md:w-64 md:border-b-0 md:border-r">
      <div className="flex items-center gap-3 border-b border-brand-700 px-5 py-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow">
          <Building2 className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-bold leading-tight text-white">Şirket İçi Portal</p>
          <p className="text-xs text-slate-300">Devam & Görev Sistemi</p>
        </div>
      </div>

      <nav className="flex flex-wrap gap-1 p-3 md:flex-1 md:flex-col">
        {gorunenOgeler.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-white text-brand-900 shadow-sm"
                  : "text-slate-200 hover:bg-brand-700 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="hidden border-t border-brand-700 px-4 py-3 text-xs text-slate-300 md:block">
        <p className="font-semibold text-white">Saat Dilimi: Europe/Istanbul</p>
        <p className="mt-0.5 text-slate-400">Tek Şirket / Tek Konum Sürümü</p>
      </div>
    </aside>
  );
}
