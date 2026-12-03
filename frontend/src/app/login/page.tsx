"use client";
// Ahmad Alamin - 230404933 (UC-01 Oturum Acma Ekrani ve Demo Rol Hizli Girisleri - IK-01)
import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import {
  Building2,
  CalendarCheck2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  User,
} from "lucide-react";
import { AlertBanner } from "@/components/common/AlertBanner";
import { useAuth } from "@/context/AuthContext";
import { requestPasswordReset, toAlertError } from "@/services/api";
import { AlertState } from "@/types/domain";

const DEMO_HESAPLAR = [
  { label: "Çalışan", username: "calisan", role: "CALISAN" },
  { label: "Yönetici", username: "yonetici", role: "DEPARTMAN_YONETICISI" },
  { label: "İK Sorumlusu", username: "ik", role: "IK_HESAP_SORUMLUSU" },
  { label: "Sistem Yön.", username: "admin", role: "SISTEM_YONETICISI" },
  { label: "Pasif Hesap Testi (IK-01)", username: "pasif_calisan", role: "PASIF" },
];

export default function LoginPage() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const { user, login } = useAuth();
  const [kullaniciAdi, setKullaniciAdi] = useState("");
  const [sifre, setSifre] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showDemo, setShowDemo] = useState(false);
  const [showForgotBox, setShowForgotBox] = useState(false);
  const [forgotUsername, setForgotUsername] = useState("");
  const [forgotContact, setForgotContact] = useState("");
  const [alert, setAlert] = useState<AlertState | null>(null);

  useEffect(() => {
    if (user) {
      router.replace("/dashboard");
    }
  }, [user, router]);

  useGSAP(
    () => {
      gsap.from(".login-reveal", {
        y: 10,
        autoAlpha: 0,
        duration: 0.45,
        stagger: 0.05,
        ease: "expo.out",
        clearProps: "transform",
      });
    },
    { scope: containerRef }
  );

  // İK-01: Kullanıcı adı, şifre ve hesap aktiflik doğrulaması sunucuda kontrol edilir.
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

  const toggleForgotBox = () => {
    setShowForgotBox((prev) => {
      const next = !prev;
      if (next) {
        setShowDemo(false);
        if (kullaniciAdi.trim()) {
          setForgotUsername(kullaniciAdi.trim());
        }
      }
      return next;
    });
  };

  const toggleDemoBox = () => {
    setShowDemo((prev) => {
      const next = !prev;
      if (next) {
        setShowForgotBox(false);
      }
      return next;
    });
  };

  // İK-01: Oturum açamayan kullanıcının şifre sıfırlama talebi Sistem Yöneticilerine iletilir.
  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    const trimmed = forgotUsername.trim();
    if (!trimmed) {
      setAlert({
        type: "error",
        rule: "DOGRULAMA",
        message: "Lütfen kullanıcı adınızı girin.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await requestPasswordReset(trimmed, forgotContact);
      setAlert({
        type: "success",
        rule: "IK-01",
        message: res.message,
      });
      setShowForgotBox(false);
      setForgotUsername("");
      setForgotContact("");
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={containerRef} className="grid min-h-screen grid-cols-1 lg:h-screen lg:grid-cols-2 lg:overflow-hidden">
      {/* Left Half: Full-bleed Navy Brand Column */}
      <section className="relative flex flex-col justify-between overflow-hidden bg-[#152347] p-8 text-white lg:h-screen lg:p-12">
        {/* Subtle concentric arc/ring curves in top-right */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 h-56 w-56 rounded-full border border-white/[0.05]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-28 -top-28 rounded-full border border-white/[0.05]"
          style={{ width: "350px", height: "350px" }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-44 -top-44 rounded-full border border-white/[0.05]"
          style={{ width: "490px", height: "490px" }}
        />

        {/* Top Brand Header */}
        <div className="login-reveal relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[7px] bg-[#354FDE] text-white shadow-sm">
            <Building2 size={18} strokeWidth={1.5} />
          </div>
          <div>
            <p className="text-[14px] font-semibold leading-tight text-white">Şirket Portalı</p>
            <p className="text-[11px] text-[#9FB0D1]">Devam ve görev yönetimi</p>
          </div>
        </div>

        {/* Centered Value Proposition */}
        <div className="login-reveal relative z-10 my-auto py-8">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#9FB0D1]">
            KURUMSAL PORTAL
          </p>
          <h1 className="mt-3 max-w-[460px] text-[30px] font-bold leading-[1.2] tracking-[-0.02em] text-white">
            Şirketinizin iş akışını tek yerden takip edin.
          </h1>
          <p className="mt-3.5 max-w-md text-[14px] leading-relaxed text-slate-300">
            Mesainizi ofis konum doğrulaması ile kaydedin, izin taleplerinizi yönetin ve görev süreçlerinizi tek merkezden izleyin.
          </p>
        </div>

        {/* Minimal Single-Line Footer */}
        <div className="login-reveal relative z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-white/10 pt-4 text-[11.5px] text-slate-300 lg:flex-nowrap">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <MapPin size={14} strokeWidth={1.5} className="shrink-0 text-slate-400" />
            Ofis Konum Doğrulama
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <CalendarCheck2 size={14} strokeWidth={1.5} className="shrink-0 text-slate-400" />
            İzin &amp; Görev Akışı
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Clock size={14} strokeWidth={1.5} className="shrink-0 text-slate-400" />
            Europe / İstanbul
          </span>
        </div>
      </section>

      {/* Right Half: Borderless Centered White Login Form */}
      <section className="flex flex-col items-center bg-white px-6 py-6 text-[#172347] lg:h-screen lg:overflow-y-auto lg:py-8">
        <div className="login-reveal my-auto w-full max-w-[380px]">
          <div className="mb-4">
            <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#354FDE]">
              <ShieldCheck size={17} strokeWidth={1.5} />
            </div>
            <h2 className="text-[27px] font-bold leading-tight tracking-[-0.02em] text-[#172347]">
              Oturum Aç
            </h2>
            <p className="mt-1 text-[12px] text-[#5B6B8C]">
              Şirket hesabınızla çalışma panelinizi açın.
            </p>
          </div>

          <div className="mb-3.5">
            <AlertBanner alert={alert} onClose={() => setAlert(null)} />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-[#172347]">
                Kullanıcı adı
              </label>
              <div className="relative">
                <User
                  size={15}
                  strokeWidth={1.5}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6B8C]"
                />
                <input
                  type="text"
                  value={kullaniciAdi}
                  onChange={(e) => setKullaniciAdi(e.target.value)}
                  placeholder="Kullanıcı adınızı girin"
                  required
                  className="h-[36px] w-full rounded-[7px] border border-[#E0E7F2] bg-white pl-9 pr-3 text-[12px] text-[#172347] placeholder:text-[#8E9DBB] focus:border-[#354FDE] focus:outline-none focus:ring-2 focus:ring-[#354FDE]/15"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-[#172347]">
                Şifre
              </label>
              <div className="relative">
                <Lock
                  size={15}
                  strokeWidth={1.5}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6B8C]"
                />
                <input
                  type="password"
                  value={sifre}
                  onChange={(e) => setSifre(e.target.value)}
                  placeholder="Şifrenizi girin"
                  required
                  className="h-[36px] w-full rounded-[7px] border border-[#E0E7F2] bg-white pl-9 pr-3 text-[12px] text-[#172347] placeholder:text-[#8E9DBB] focus:border-[#354FDE] focus:outline-none focus:ring-2 focus:ring-[#354FDE]/15"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[36px] w-full items-center justify-center rounded-[7px] bg-[#354FDE] px-4 text-[12px] font-medium text-white transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#2940C4] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Giriş yapılıyor..." : "Oturum aç →"}
            </button>
          </form>

          <div className="mt-2.5">
            <div className="text-center">
              <button
                type="button"
                aria-expanded={showForgotBox}
                disabled={submitting}
                onClick={toggleForgotBox}
                className="inline-flex items-center gap-1 rounded-[7px] px-2 py-1 text-[11.5px] font-medium text-[#354FDE] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#EEF2FF] hover:text-[#2940C4] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>Şifremi unuttum / Giriş sorunu bildir</span>
              </button>
            </div>

            {showForgotBox && (
              <form
                onSubmit={handleForgotSubmit}
                className="mt-2 space-y-2 rounded-[9px] border border-[#E0E7F2] bg-[#F5F7FC] p-3"
              >
                <div>
                  <label
                    htmlFor="forgot-username"
                    className="mb-1 block text-[11px] font-semibold text-[#172347]"
                  >
                    Kullanıcı adı
                  </label>
                  <div className="relative">
                    <User
                      size={14}
                      strokeWidth={1.5}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6B8C]"
                    />
                    <input
                      id="forgot-username"
                      type="text"
                      value={forgotUsername}
                      onChange={(e) => setForgotUsername(e.target.value)}
                      placeholder="Kullanıcı adınızı girin"
                      disabled={submitting}
                      required
                      className="h-[33px] w-full rounded-[7px] border border-[#E0E7F2] bg-white pl-9 pr-3 text-[12px] text-[#172347] placeholder:text-[#8E9DBB] focus:border-[#354FDE] focus:outline-none focus:ring-2 focus:ring-[#354FDE]/15 disabled:opacity-60"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="forgot-contact"
                    className="mb-1 block text-[11px] font-semibold text-[#172347]"
                  >
                    İletişim bilgisi (E-posta / Dahili no)
                  </label>
                  <div className="relative">
                    <Mail
                      size={14}
                      strokeWidth={1.5}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6B8C]"
                    />
                    <input
                      id="forgot-contact"
                      type="text"
                      maxLength={120}
                      value={forgotContact}
                      onChange={(e) => setForgotContact(e.target.value)}
                      placeholder="örnek: ad@sirket.com veya dahili 104"
                      disabled={submitting}
                      className="h-[33px] w-full rounded-[7px] border border-[#E0E7F2] bg-white pl-9 pr-3 text-[12px] text-[#172347] placeholder:text-[#8E9DBB] focus:border-[#354FDE] focus:outline-none focus:ring-2 focus:ring-[#354FDE]/15 disabled:opacity-60"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[33px] w-full items-center justify-center rounded-[7px] bg-[#354FDE] px-3 text-[11.5px] font-medium text-white transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#2940C4] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? "Gönderiliyor..." : "Yöneticiye Bildir"}
                </button>
              </form>
            )}
          </div>

          {/* Discreet Collapsed Demo Accounts Toggle */}
          <div className="mt-4 border-t border-[#E0E7F2] pt-3">
            <div className="flex justify-center">
              <button
                type="button"
                aria-expanded={showDemo}
                onClick={toggleDemoBox}
                className="inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-[11.5px] font-medium text-[#5B6B8C] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#F5F7FC] hover:text-[#172347] active:scale-[0.98]"
              >
                <span>Demo hesapları</span>
                {showDemo ? (
                  <ChevronUp size={14} strokeWidth={1.5} />
                ) : (
                  <ChevronDown size={14} strokeWidth={1.5} />
                )}
              </button>
            </div>

            {showDemo && (
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                {DEMO_HESAPLAR.map((hesap) => {
                  const isPassive = hesap.role === "PASIF";
                  return (
                    <button
                      key={hesap.username}
                      type="button"
                      disabled={submitting}
                      onClick={() => quickLogin(hesap.username)}
                      className={`flex min-h-[32px] items-center justify-between gap-1.5 rounded-[7px] border px-2.5 py-1 text-left text-[11px] font-medium transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${
                        isPassive
                          ? "col-span-2 border-[#F2C7CF] bg-[#FFEDF0] text-[#9B3041] hover:bg-[#FCE1E6]"
                          : "border-[#E0E7F2] bg-[#F5F7FC] text-[#172347] hover:border-[#354FDE]/40 hover:bg-[#EEF2FF]"
                      }`}
                    >
                      <span className="truncate">{hesap.label}</span>
                      <span className="shrink-0 font-mono text-[10px] opacity-80">
                        @{hesap.username}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
