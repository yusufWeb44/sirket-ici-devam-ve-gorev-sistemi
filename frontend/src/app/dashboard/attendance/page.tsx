"use client";
// Ahmad Alamin - 230404933 (UC-02 & UC-03 Ise Giris/Cikis, GPS/Konum Dogrulama - IK-03, IK-04, IK-05)
// Mohamad BIRAHJAKLI - 230404939 (Devam Duzeltme Talebi Olusturma ve Takip - IK-07)
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Crosshair,
  LogIn,
  LogOut,
  MapPin,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { AlertBanner } from "@/components/common/AlertBanner";
import { StatusBadge } from "@/components/common/StatusBadge";
import { apiRequest, toAlertError } from "@/services/api";
import { AlertState, DevamDuzeltmeTalebi, DevamKaydi, DuzeltmeTuru } from "@/types/domain";

interface AttendanceResponse {
  success: boolean;
  sunucuTarihi: string;
  sunucuSaati: string;
  bugunkuKayit: DevamKaydi | null;
  ayarlar: {
    sirketEnlem: number;
    sirketBoylam: number;
    kabulYaricapiMetre: number;
    maksimumBelirsizlikMetre: number;
    mesaiBaslangic: string;
    mesaiBitis: string;
    zamanDilimi: string;
  };
  kayitlar: DevamKaydi[];
}

type LocationCheckState = "idle" | "in_range" | "out_of_range" | "permission_denied";

function hesaplaMesafeMetre(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export default function AttendancePage() {
  const [data, setData] = useState<AttendanceResponse | null>(null);
  const [talepler, setTalepler] = useState<DevamDuzeltmeTalebi[]>([]);
  const [enlem, setEnlem] = useState("41.0083");
  const [boylam, setBoylam] = useState("28.9785");
  const [dogrulukPayi, setDogrulukPayi] = useState("15");
  const [locationState, setLocationState] = useState<LocationCheckState>("idle");
  const [hesaplananMesafe, setHesaplananMesafe] = useState<number | null>(null);
  const [loadingGps, setLoadingGps] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [corrSubmitting, setCorrSubmitting] = useState(false);
  const [alert, setAlert] = useState<AlertState | null>(null);

  // IK-07 Duzeltme Talebi Formu
  const [duzTarih, setDuzTarih] = useState("");
  const [duzTuru, setDuzTuru] = useState<DuzeltmeTuru>(DuzeltmeTuru.EKSIK_CIKIS);
  const [duzGerekce, setDuzGerekce] = useState("");

  const hasCheckedIn = Boolean(data?.bugunkuKayit?.girisZamani);
  const hasCheckedOut = Boolean(data?.bugunkuKayit?.cikisZamani);

  const evaluateCoordinates = useCallback(
    (latStr: string, lonStr: string, accStr: string, currentData: AttendanceResponse | null) => {
      if (locationState === "permission_denied") return;
      const lat = Number(latStr);
      const lon = Number(lonStr);
      const acc = Number(accStr);
      if (Number.isNaN(lat) || Number.isNaN(lon) || Number.isNaN(acc)) {
        setLocationState("idle");
        setHesaplananMesafe(null);
        return;
      }

      const merkezLat = currentData?.ayarlar.sirketEnlem ?? 41.0082;
      const merkezLon = currentData?.ayarlar.sirketBoylam ?? 28.9784;
      const yaricap = currentData?.ayarlar.kabulYaricapiMetre ?? 50;
      const maxBelirsizlik = currentData?.ayarlar.maksimumBelirsizlikMetre ?? 100;

      const dist = hesaplaMesafeMetre(lat, lon, merkezLat, merkezLon);
      setHesaplananMesafe(Math.round(dist));

      if (acc > maxBelirsizlik || dist + Math.max(0, acc) > yaricap) {
        setLocationState("out_of_range");
      } else {
        setLocationState("in_range");
      }
    },
    [locationState]
  );

  const loadData = useCallback(async () => {
    try {
      const [attRes, corrRes] = await Promise.all([
        apiRequest<AttendanceResponse>("/attendance/my"),
        apiRequest<{ success: boolean; talepler: DevamDuzeltmeTalebi[] }>("/attendance/corrections/my"),
      ]);
      setData(attRes);
      setTalepler(corrRes.talepler);
      setDuzTarih((prev) => prev || attRes.sunucuTarihi);
      evaluateCoordinates(enlem, boylam, dogrulukPayi, attRes);
    } catch (err) {
      setAlert(toAlertError(err));
    }
  }, [boylam, dogrulukPayi, enlem, evaluateCoordinates]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    evaluateCoordinates(enlem, boylam, dogrulukPayi, data);
  }, [enlem, boylam, dogrulukPayi, data, evaluateCoordinates]);

  const fetchBrowserLocation = () => {
    setAlert(null);
    if (!navigator.geolocation) {
      setLocationState("permission_denied");
      setAlert({
        type: "error",
        rule: "IK-03",
        message: "Tarayıcınız konum API'sini desteklemiyor. Test koordinatlarını manuel girebilirsiniz.",
      });
      return;
    }
    setLoadingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = pos.coords.latitude.toFixed(6);
        const nextLon = pos.coords.longitude.toFixed(6);
        const nextAcc = Math.round(pos.coords.accuracy).toString();
        setEnlem(nextLat);
        setBoylam(nextLon);
        setDogrulukPayi(nextAcc);
        setLocationState("idle");
        setLoadingGps(false);
        evaluateCoordinates(nextLat, nextLon, nextAcc, data);
        setAlert({
          type: "success",
          rule: "UC-03",
          message: "Tarayıcı konumu başarıyla alındı.",
        });
      },
      () => {
        setLoadingGps(false);
        setLocationState("permission_denied");
        setAlert({
          type: "error",
          rule: "IK-03",
          message: "Konum izni reddedildi veya cihazdan konum alınamadı. Devam kaydı oluşturulamaz.",
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleCheckIn = async () => {
    if (submitting || hasCheckedIn) return;
    setAlert(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          enlem: Number(enlem),
          boylam: Number(boylam),
          dogrulukPayi: Number(dogrulukPayi),
        }),
      });
      setAlert({ type: "success", rule: "IK-05", message: res.message });
      await loadData();
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async () => {
    if (submitting || !hasCheckedIn || hasCheckedOut) return;
    setAlert(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/attendance/check-out", {
        method: "POST",
        body: JSON.stringify({
          enlem: Number(enlem),
          boylam: Number(boylam),
          dogrulukPayi: Number(dogrulukPayi),
        }),
      });
      setAlert({ type: "success", rule: "IK-05", message: res.message });
      await loadData();
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCorrectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (corrSubmitting) return;
    setAlert(null);
    setCorrSubmitting(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/attendance/corrections", {
        method: "POST",
        body: JSON.stringify({
          tarih: duzTarih,
          duzeltmeTuru: duzTuru,
          gerekce: duzGerekce,
        }),
      });
      setAlert({ type: "success", rule: "IK-07", message: res.message });
      setDuzGerekce("");
      await loadData();
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setCorrSubmitting(false);
    }
  };

  const formatDateTime = (iso: string | null) => {
    if (!iso) return "-";
    return new Date(iso).toLocaleTimeString("tr-TR", {
      timeZone: data?.ayarlar.zamanDilimi || "Europe/Istanbul",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const summaryStats = useMemo(() => {
    const kayitlar = data?.kayitlar ?? [];
    let toplamYesil = 0;
    let toplamKirmizi = 0;
    let fazlaMesaiDakika = 0;

    for (const k of kayitlar) {
      toplamYesil += k.kesinlesenYesilPuan || 0;
      toplamKirmizi += k.kirmiziPuan || 0;
      if (k.girisZamani && k.cikisZamani) {
        const giris = new Date(k.girisZamani).getTime();
        const cikis = new Date(k.cikisZamani).getTime();
        const calisilanDk = Math.max(0, Math.round((cikis - giris) / 60000));
        const standartDk = 8 * 60;
        if (calisilanDk > standartDk) {
          fazlaMesaiDakika += calisilanDk - standartDk;
        }
      }
    }

    const saat = Math.floor(fazlaMesaiDakika / 60);
    const dk = fazlaMesaiDakika % 60;
    const fazlaMesaiLabel = saat > 0 ? `${saat} sa ${dk} dk` : `${dk} dk`;

    return {
      fazlaMesaiLabel,
      toplamYesil,
      toplamKirmizi,
    };
  }, [data?.kayitlar]);

  const puanHareketleri = useMemo(() => {
    const kayitlar = data?.kayitlar ?? [];
    return kayitlar.filter(
      (k) =>
        (k.adayYesilPuan && k.adayYesilPuan > 0) ||
        (k.kesinlesenYesilPuan && k.kesinlesenYesilPuan > 0) ||
        (k.kirmiziPuan && k.kirmiziPuan > 0) ||
        String(k.durum) === "ASIRI_GEC" ||
        String(k.durum) === "GEC" ||
        String(k.durum) === "ERKEN"
    );
  }, [data?.kayitlar]);

  const yaricap = data?.ayarlar.kabulYaricapiMetre ?? 50;

  return (
    <div className="space-y-6 bg-[#F8FAFC] p-1">
      {/* Başlık ve Günlük Durum Özeti */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Mesai ve Puanlarım</h2>
          <p className="text-sm text-slate-500">
            Ofis Konum Doğrulamalı Giriş/Çıkış (50m) • Saat Dilimi: {data?.ayarlar.zamanDilimi ?? "Europe/Istanbul"}
          </p>
        </div>
        {data && (
          <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 text-xs text-slate-600 shadow-xs">
            <span className="font-semibold text-slate-800">Bugün:</span> {data.sunucuTarihi} •{" "}
            <span className="font-semibold text-slate-800">Planlanan:</span> {data.ayarlar.mesaiBaslangic} -{" "}
            {data.ayarlar.mesaiBitis}
          </div>
        )}
      </div>

      <AlertBanner alert={alert} onClose={() => setAlert(null)} />

      {/* 3 Özet Kart: Fazla Mesai, Yeşil Puan, Kırmızı Puan */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Fazla mesai</span>
            <Clock className="h-4 w-4 text-[#2563EB]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{summaryStats.fazlaMesaiLabel}</p>
          <p className="mt-1 text-xs text-slate-400">Kayıtlı giriş/çıkış toplamı</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Yeşil puan</span>
            <Award className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{summaryStats.toplamYesil}</p>
          <p className="mt-1 text-xs text-slate-400">Kesinleşmiş olumlu puan</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Kırmızı puan</span>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-700">{summaryStats.toplamKirmizi}</p>
          <p className="mt-1 text-xs text-slate-400">Geç giriş kesinti puanı</p>
        </div>
      </div>

      {/* Günlük Mesai Kartı + Düzeltme Talebi Formu */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-[#2563EB]" />
              <h3 className="text-base font-semibold text-slate-900">Ofis Konumu & Günlük Giriş / Çıkış</h3>
            </div>
            {data && (
              <span className="text-xs text-slate-500">
                Ofis Merkezi: ({data.ayarlar.sirketEnlem}, {data.ayarlar.sirketBoylam}) • Alan: {yaricap}m
              </span>
            )}
          </div>

          {/* Konum Durum Şeridi (İçinde / Dışında / İzin Reddedildi) */}
          <div className="mt-4">
            {locationState === "in_range" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-xs text-emerald-900">
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    Ofis alanı içinde (Geçerli) • Ofis merkezine uzaklık:{" "}
                    <strong>{hesaplananMesafe ?? 0} m</strong> / Sınır: {yaricap} m
                  </span>
                </div>
                <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  Ofiste Doğrulandı
                </span>
              </div>
            )}

            {locationState === "out_of_range" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-2.5 text-xs text-rose-900">
                <div className="flex items-center gap-2 font-medium">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>
                    Ofis alanı dışında veya doğruluk sınırı aşıldı • Mesafe:{" "}
                    <strong>{hesaplananMesafe ?? "-"} m</strong> (İzin verilen alan: {yaricap} m)
                  </span>
                </div>
                <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  Alan Dışı
                </span>
              </div>
            )}

            {locationState === "permission_denied" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-900">
                <div className="flex items-center gap-2 font-medium">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    Konum izni kapalı veya tarayıcı erişimi reddedildi. Ofis girişi için konum izni gereklidir.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={fetchBrowserLocation}
                  className="rounded-lg bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-800"
                >
                  Tekrar Kontrol Et
                </button>
              </div>
            )}

            {locationState === "idle" && (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                <MapPin className="h-4 w-4 text-slate-500" />
                <span>Konum koordinatları kontrol edilmeye hazır ({yaricap} m ofis yarıçapı).</span>
              </div>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Enlem (Latitude)</label>
              <input
                type="number"
                step="any"
                value={enlem}
                onChange={(e) => {
                  setLocationState("idle");
                  setEnlem(e.target.value);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Boylam (Longitude)</label>
              <input
                type="number"
                step="any"
                value={boylam}
                onChange={(e) => {
                  setLocationState("idle");
                  setBoylam(e.target.value);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Doğruluk Payı (metre)</label>
              <input
                type="number"
                step="any"
                value={dogrulukPayi}
                onChange={(e) => {
                  setLocationState("idle");
                  setDogrulukPayi(e.target.value);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={fetchBrowserLocation}
              disabled={loadingGps}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {loadingGps ? "Konum alınıyor..." : "Tarayıcı GPS Konumunu Al"}
            </button>
            <button
              type="button"
              onClick={() => {
                setLocationState("idle");
                setEnlem("41.0083");
                setBoylam("28.9785");
                setDogrulukPayi("15");
              }}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100"
            >
              Test: Ofis İçi (Geçerli)
            </button>
            <button
              type="button"
              onClick={() => {
                setLocationState("idle");
                setEnlem("41.0250");
                setBoylam("28.9990");
                setDogrulukPayi("15");
              }}
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800 transition hover:bg-rose-100"
            >
              Test: Ofis Dışı (IK-03 Red)
            </button>
            <button
              type="button"
              onClick={() => {
                setLocationState("idle");
                setEnlem("41.0083");
                setBoylam("28.9785");
                setDogrulukPayi("120");
              }}
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 transition hover:bg-amber-100"
            >
              Test: Yüksek Belirsizlik (IK-03 Red)
            </button>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={submitting || hasCheckedIn}
              onClick={handleCheckIn}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              {submitting ? "İşleniyor..." : hasCheckedIn ? "Giriş Yapıldı" : "İşe Giriş Yap"}
            </button>
            <button
              type="button"
              disabled={submitting || !hasCheckedIn || hasCheckedOut}
              onClick={handleCheckOut}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" />
              {submitting ? "İşleniyor..." : hasCheckedOut ? "Çıkış Yapıldı" : "İşe Çıkış Yap"}
            </button>
          </div>

          {data?.bugunkuKayit && (
            <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-xs">
              <span className="font-semibold text-slate-700">Bugünkü Kayıt ({data.sunucuTarihi}):</span>
              <StatusBadge value={data.bugunkuKayit.durum} />
              <span>Giriş: {formatDateTime(data.bugunkuKayit.girisZamani)}</span>
              <span>Çıkış: {formatDateTime(data.bugunkuKayit.cikisZamani)}</span>
            </div>
          )}
        </div>

        {/* IK-07 Düzeltme Talebi Formu */}
        <form
          onSubmit={handleCorrectionSubmit}
          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Wrench className="h-5 w-5 text-amber-600" />
            <h3 className="text-base font-semibold text-slate-900">Düzeltme Talebi (IK-07)</h3>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Çalışan devam kayıtlarını doğrudan düzenleyemez; gerekçeli talep Sistem Yöneticisi onayına gider.
          </p>
          <div className="mt-3 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Tarih</label>
              <input
                type="date"
                value={duzTarih}
                onChange={(e) => setDuzTarih(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Talep Türü</label>
              <select
                value={duzTuru}
                onChange={(e) => setDuzTuru(e.target.value as DuzeltmeTuru)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              >
                <option value={DuzeltmeTuru.EKSIK_CIKIS}>Eksik Çıkış</option>
                <option value={DuzeltmeTuru.EKSIK_GIRIS}>Eksik Giriş</option>
                <option value={DuzeltmeTuru.KONUM_HATASI}>Konum Hatası</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Gerekçe</label>
              <textarea
                rows={2}
                value={duzGerekce}
                onChange={(e) => setDuzGerekce(e.target.value)}
                placeholder="Örn: Elektrik kesintisi nedeniyle çıkış yapamadım"
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={corrSubmitting}
              className="w-full rounded-xl bg-amber-600 py-2 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {corrSubmitting ? "Gönderiliyor..." : "Düzeltme Talebi Gönder"}
            </button>
          </div>
        </form>
      </div>

      {/* Devam Kayıtlarım Tablosu */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Devam kayıtlarım (IK-02)</h3>
          <span className="text-xs text-slate-500">{data?.kayitlar.length ?? 0} kayıt</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2.5">Tarih</th>
                <th className="px-3 py-2.5">Giriş</th>
                <th className="px-3 py-2.5">Çıkış</th>
                <th className="px-3 py-2.5">Durum</th>
                <th className="px-3 py-2.5">Aday Yeşil</th>
                <th className="px-3 py-2.5">Kesinleşen Yeşil</th>
                <th className="px-3 py-2.5">Kırmızı</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!data?.kayitlar.length ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                    Kayıt bulunamadı.
                  </td>
                </tr>
              ) : (
                data.kayitlar.map((k) => (
                  <tr key={k.kayitId} className="transition hover:bg-slate-50/80">
                    <td className="px-3 py-2.5 font-medium text-slate-900">{k.tarih.slice(0, 10)}</td>
                    <td className="px-3 py-2.5 text-slate-700">{formatDateTime(k.girisZamani)}</td>
                    <td className="px-3 py-2.5 text-slate-700">{formatDateTime(k.cikisZamani)}</td>
                    <td className="px-3 py-2.5">
                      <StatusBadge value={k.durum} />
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{k.adayYesilPuan}</td>
                    <td className="px-3 py-2.5 font-semibold text-emerald-700">{k.kesinlesenYesilPuan}</td>
                    <td className="px-3 py-2.5 font-semibold text-rose-700">{k.kirmiziPuan}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Puan Hareketlerim Bölümü */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Puan hareketlerim</h3>
          <span className="text-xs text-slate-500">{puanHareketleri.length} hareket</span>
        </div>
        {puanHareketleri.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">Bu dönem için puan hareketi bulunmuyor.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {puanHareketleri.map((k) => (
              <div
                key={`puan-${k.kayitId}`}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-semibold text-slate-800">{k.tarih.slice(0, 10)}</span>
                  <StatusBadge value={k.durum} />
                  <span className="text-slate-600">
                    Giriş: {formatDateTime(k.girisZamani)} • Aday Yeşil: {k.adayYesilPuan}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-semibold">
                  {k.kesinlesenYesilPuan > 0 && (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                      +{k.kesinlesenYesilPuan} yeşil
                    </span>
                  )}
                  {k.kirmiziPuan > 0 && (
                    <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-rose-700">
                      +{k.kirmiziPuan} kırmızı
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Gönderdiğim Düzeltme Talepleri */}
      {talepler.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="mb-3 text-base font-semibold text-slate-900">Gönderdiğim Düzeltme Talepleri</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">Tarih</th>
                  <th className="px-3 py-2">Tür</th>
                  <th className="px-3 py-2">Gerekçe</th>
                  <th className="px-3 py-2">Durum</th>
                  <th className="px-3 py-2">Yönetici Karar Gerekçesi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {talepler.map((t) => (
                  <tr key={t.talepId} className="hover:bg-slate-50/80">
                    <td className="px-3 py-2 text-slate-900">{t.tarih.slice(0, 10)}</td>
                    <td className="px-3 py-2 text-slate-700">{t.duzeltmeTuru}</td>
                    <td className="px-3 py-2 text-slate-700">{t.gerekce}</td>
                    <td className="px-3 py-2">
                      <StatusBadge value={t.durum} />
                    </td>
                    <td className="px-3 py-2 text-slate-600">{t.kararGerekcesi || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}