"use client";
// Ahmad Alamin - 230404933 (UC-02 & UC-03 Ise Giris/Cikis, GPS/Konum Dogrulama - IK-03, IK-04, IK-05)
// Mohamad BIRAHJAKLI - 230404939 (Devam Duzeltme Talebi Olusturma ve Takip - IK-07)
import React, { useCallback, useEffect, useState } from "react";
import { Crosshair, LogIn, LogOut, MapPin, Wrench } from "lucide-react";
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

export default function AttendancePage() {
  const [data, setData] = useState<AttendanceResponse | null>(null);
  const [talepler, setTalepler] = useState<DevamDuzeltmeTalebi[]>([]);
  const [enlem, setEnlem] = useState("41.0083");
  const [boylam, setBoylam] = useState("28.9785");
  const [dogrulukPayi, setDogrulukPayi] = useState("15");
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

  const loadData = useCallback(async () => {
    try {
      const [attRes, corrRes] = await Promise.all([
        apiRequest<AttendanceResponse>("/attendance/my"),
        apiRequest<{ success: boolean; talepler: DevamDuzeltmeTalebi[] }>("/attendance/corrections/my"),
      ]);
      setData(attRes);
      setTalepler(corrRes.talepler);
      setDuzTarih((prev) => prev || attRes.sunucuTarihi);
    } catch (err) {
      setAlert(toAlertError(err));
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const fetchBrowserLocation = () => {
    setAlert(null);
    if (!navigator.geolocation) {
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
        setEnlem(pos.coords.latitude.toFixed(6));
        setBoylam(pos.coords.longitude.toFixed(6));
        setDogrulukPayi(Math.round(pos.coords.accuracy).toString());
        setLoadingGps(false);
        setAlert({
          type: "success",
          rule: "UC-03",
          message: "Tarayıcı konumu başarıyla alındı.",
        });
      },
      () => {
        setLoadingGps(false);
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
      timeZone: "Europe/Istanbul",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Devam Takibi ve Konum Doğrulama</h2>
        <p className="text-sm text-slate-500">
          UC-02 İşe Giriş/Çıkış & UC-03 Konum Kontrolü • Sunucu Zamanı: {data?.ayarlar.zamanDilimi ?? "Europe/Istanbul"}
        </p>
      </div>

      <AlertBanner alert={alert} onClose={() => setAlert(null)} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-brand-700" />
              <h3 className="text-base font-semibold text-slate-800">Anlık Konum & Giriş / Çıkış</h3>
            </div>
            {data && (
              <span className="text-xs text-slate-500">
                Şirket Merkezi: ({data.ayarlar.sirketEnlem}, {data.ayarlar.sirketBoylam}) • Yarıçap: {data.ayarlar.kabulYaricapiMetre}m
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Enlem (Latitude)</label>
              <input
                type="number"
                step="any"
                value={enlem}
                onChange={(e) => setEnlem(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Boylam (Longitude)</label>
              <input
                type="number"
                step="any"
                value={boylam}
                onChange={(e) => setBoylam(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Doğruluk Payı (metre)</label>
              <input
                type="number"
                step="any"
                value={dogrulukPayi}
                onChange={(e) => setDogrulukPayi(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={fetchBrowserLocation}
              disabled={loadingGps}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {loadingGps ? "Konum alınıyor..." : "Tarayıcı GPS Konumunu Al"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEnlem("41.0083");
                setBoylam("28.9785");
                setDogrulukPayi("15");
              }}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
            >
              Test: Şirket İçi (Geçerli)
            </button>
            <button
              type="button"
              onClick={() => {
                setEnlem("41.0250");
                setBoylam("28.9990");
                setDogrulukPayi("15");
              }}
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100"
            >
              Test: Şirket Dışı (IK-03 Red)
            </button>
            <button
              type="button"
              onClick={() => {
                setEnlem("41.0083");
                setBoylam("28.9785");
                setDogrulukPayi("120");
              }}
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              Test: Yüksek Belirsizlik (IK-03 Red)
            </button>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={submitting || hasCheckedIn}
              onClick={handleCheckIn}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              {submitting ? "İşleniyor..." : hasCheckedIn ? "Giriş Yapıldı" : "İşe Giriş Yap"}
            </button>
            <button
              type="button"
              disabled={submitting || !hasCheckedIn || hasCheckedOut}
              onClick={handleCheckOut}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" />
              {submitting ? "İşleniyor..." : hasCheckedOut ? "Çıkış Yapıldı" : "İşe Çıkış Yap"}
            </button>
          </div>

          {data?.bugunkuKayit && (
            <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
              <span className="font-semibold text-slate-700">Bugünkü Kayıt ({data.sunucuTarihi}):</span>
              <StatusBadge value={data.bugunkuKayit.durum} />
              <span>Giriş: {formatDateTime(data.bugunkuKayit.girisZamani)}</span>
              <span>Çıkış: {formatDateTime(data.bugunkuKayit.cikisZamani)}</span>
            </div>
          )}
        </div>

        <form onSubmit={handleCorrectionSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Wrench className="h-5 w-5 text-amber-600" />
            <h3 className="text-base font-semibold text-slate-800">Düzeltme Talebi (IK-07)</h3>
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
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Talep Türü</label>
              <select
                value={duzTuru}
                onChange={(e) => setDuzTuru(e.target.value as DuzeltmeTuru)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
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
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={corrSubmitting}
              className="w-full rounded-xl bg-amber-600 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {corrSubmitting ? "Gönderiliyor..." : "Düzeltme Talebi Gönder"}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-base font-semibold text-slate-800">Kişisel Devam Kayıtlarım (IK-02)</h3>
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
                  <tr key={k.kayitId} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-medium">{k.tarih.slice(0, 10)}</td>
                    <td className="px-3 py-2.5">{formatDateTime(k.girisZamani)}</td>
                    <td className="px-3 py-2.5">{formatDateTime(k.cikisZamani)}</td>
                    <td className="px-3 py-2.5">
                      <StatusBadge value={k.durum} />
                    </td>
                    <td className="px-3 py-2.5">{k.adayYesilPuan}</td>
                    <td className="px-3 py-2.5 font-semibold text-emerald-700">{k.kesinlesenYesilPuan}</td>
                    <td className="px-3 py-2.5 font-semibold text-rose-700">{k.kirmiziPuan}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {talepler.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-base font-semibold text-slate-800">Gönderdiğim Düzeltme Talepleri</h3>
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
                  <tr key={t.talepId}>
                    <td className="px-3 py-2">{t.tarih.slice(0, 10)}</td>
                    <td className="px-3 py-2">{t.duzeltmeTuru}</td>
                    <td className="px-3 py-2">{t.gerekce}</td>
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
