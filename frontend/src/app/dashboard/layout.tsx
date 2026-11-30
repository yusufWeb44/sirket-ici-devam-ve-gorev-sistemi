"use client";
// Youssef AYOUBI - 230404906 (Korumali Yonetim Paneli Kabugu - IK-01)
import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { KeyRound, ShieldAlert, X } from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { useAuth } from "@/context/AuthContext";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, bildirimler, loading, markNotificationRead } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const tempPasswordNotif = bildirimler.find(
    (b) => !b.okunduMu && b.baslik === "Geçici Şifre Tanımlandı"
  );

  const handleGoToPasswordUpdate = () => {
    if (pathname === "/dashboard") {
      const card = document.getElementById("sifre-guncelle");
      card?.scrollIntoView({ behavior: "smooth", block: "center" });
      requestAnimationFrame(() => {
        document.getElementById("mevcut-sifre-input")?.focus({ preventScroll: true });
      });
    } else {
      router.push("/dashboard#sifre-guncelle");
    }
  };

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FC]">
        <div className="flex items-center gap-2.5 rounded-[11px] border border-[#E0E7F2] bg-white px-5 py-3 shadow-sm">
          <span className="h-2 w-2 rounded-full bg-[#354FDE]" aria-hidden="true" />
          <p className="text-[12px] font-medium text-[#172347]">Oturum doğrulanıyor...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F5F7FC] text-[#172347]">
      <Sidebar mobileOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenuToggle={() => setMobileMenuOpen((prev) => !prev)} />
        <main className="dashboard-content mx-auto w-full max-w-[1218px] flex-1 px-[25px] py-5">
          {tempPasswordNotif && (
            <div
              role="alert"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[11px] border border-[#F0D290] bg-[#FFF3DB] px-4 py-3 text-[12px] text-[#855000] shadow-sm"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <ShieldAlert size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-[#855000]" />
                <div className="min-w-0">
                  <p className="font-semibold text-[#6E4100]">
                    Güvenlik Uyarısı — Geçici Şifre Kullanıyorsunuz
                  </p>
                  <p className="mt-0.5 leading-relaxed">{tempPasswordNotif.mesaj}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handleGoToPasswordUpdate}
                  className="inline-flex min-h-[33px] items-center gap-1.5 rounded-[7px] bg-[#354FDE] px-3 text-[11.5px] font-medium text-white transition-all duration-150 hover:bg-[#2940C4] active:scale-[0.98]"
                >
                  <KeyRound size={13} strokeWidth={1.5} />
                  Şifremi Değiştir
                </button>
                <button
                  type="button"
                  onClick={() => void markNotificationRead(tempPasswordNotif.bildirimId)}
                  aria-label="Uyarıyı kapat"
                  className="inline-flex h-[33px] w-[33px] items-center justify-center rounded-[7px] border border-[#E6C378] bg-white/70 text-[#855000] transition-colors hover:bg-white"
                >
                  <X size={14} strokeWidth={1.5} />
                </button>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
