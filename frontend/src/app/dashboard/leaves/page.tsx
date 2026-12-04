"use client";
// Adnan Dervis - 230404935 (UC-04 Izin Talebi Olusturma, UC-05 Degerlendirme ve Iptal - IK-08, IK-09, IK-10)
import React, { useCallback, useEffect, useState } from "react";
import { CalendarPlus, Check, ShieldBan, X } from "lucide-react";
import { AlertBanner } from "@/components/common/AlertBanner";
import { LatinDateTimeInput } from "@/components/common/LatinInput";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, toAlertError } from "@/services/api";
import { AlertState, IzinDurumu, IzinTalebi, IzinTuru, Rol } from "@/types/domain";

export default function LeavesPage() {
  const { user, refreshProfile } = useAuth();
  const [myLeaves, setMyLeaves] = useState<IzinTalebi[]>([]);
  const [teamLeaves, setTeamLeaves] = useState<IzinTalebi[]>([]);
  const [baslangicTarihi, setBaslangicTarihi] = useState("2026-12-28");
  const [bitisTarihi, setBitisTarihi] = useState("2026-12-30");
  const [izinTuru, setIzinTuru] = useState<IzinTuru>(IzinTuru.YILLIK);
  const [aciklama, setAciklama] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyLeaveId, setBusyLeaveId] = useState<number | null>(null);
  const [alert, setAlert] = useState<AlertState | null>(null);

  // Ret gerekcesi modal durumu (IK-09)
  const [rejectModalId, setRejectModalId] = useState<number | null>(null);
  const [retGerekcesi, setRetGerekcesi] = useState("");

  const isManagerOrAdmin =
    user?.rol === Rol.DEPARTMAN_YONETICISI || user?.rol === Rol.SISTEM_YONETICISI;
  const isAciklamaZorunlu = izinTuru === IzinTuru.SAGLIK || izinTuru === IzinTuru.MAZERET;
  const aciklamaPlaceholder =
    izinTuru === IzinTuru.SAGLIK
      ? "Rapor numarası veya sağlık açıklaması zorunludur"
      : izinTuru === IzinTuru.MAZERET
        ? "Mazeret gerekçesini yazınız"
        : "İzin nedeni (İsteğe bağlı)";

  const ownLeaves = myLeaves.filter((izin) => izin.calisanId === user?.kullaniciId);

  // IK-09: Kendi talepleri onay listesinde gosterilmez; departman/sistem yoneticisi talepleri sadece Sistem Yoneticisine gosterilir.
  const pendingApprovals = teamLeaves.filter(
    (izin) =>
      izin.calisanId !== user?.kullaniciId &&
      (user?.rol === Rol.SISTEM_YONETICISI ||
        (izin.calisan?.rol !== Rol.DEPARTMAN_YONETICISI && izin.calisan?.rol !== Rol.SISTEM_YONETICISI))
  );

  const loadLeaves = useCallback(async () => {
    try {
      const myRes = await apiRequest<{ success: boolean; izinler: IzinTalebi[] }>("/leaves/my");
      setMyLeaves(myRes.izinler);

      if (isManagerOrAdmin) {
        const teamRes = await apiRequest<{ success: boolean; izinler: IzinTalebi[] }>("/leaves/pending");
        setTeamLeaves(teamRes.izinler);
      } else {
        setTeamLeaves([]);
      }
    } catch (err) {
      setAlert(toAlertError(err));
    }
  }, [isManagerOrAdmin]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  // İK-08: Sağlık/Rapor ve Mazeret izinlerinde zorunlu açıklama, tarih aralığı ve çakışma kontrolü.
  const handleCreateLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    const trimmedAciklama = aciklama.trim();
    if (isAciklamaZorunlu && trimmedAciklama.length < 3) {
      setAlert({
        type: "error",
        rule: "IK-08",
        message:
          izinTuru === IzinTuru.SAGLIK
            ? "Rapor / sağlık izni için rapor numarası veya sağlık açıklaması zorunludur (en az 3 karakter)."
            : "Mazeret izni için mazeret gerekçesi zorunludur (en az 3 karakter).",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/leaves", {
        method: "POST",
        body: JSON.stringify({ baslangicTarihi, bitisTarihi, izinTuru, aciklama: trimmedAciklama }),
      });
      setAlert({ type: "success", rule: "IK-08", message: res.message });
      setAciklama("");
      await Promise.all([loadLeaves(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setSubmitting(false);
    }
  };

  // İK-10: Bekleyen izin çalışan tarafından, onaylı izin ise yetkili yönetici onayı ile iptal edilir.
  const handleCancelLeave = async (izinId: number) => {
    setAlert(null);
    setBusyLeaveId(izinId);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(`/leaves/${izinId}/cancel`, {
        method: "PATCH",
      });
      setAlert({ type: "success", rule: "IK-10", message: res.message });
      await Promise.all([loadLeaves(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyLeaveId(null);
    }
  };

  // İK-09: Kendi iznini onaylama engeli ve red durumunda zorunlu ret gerekçesi kontrolü.
  const handleEvaluate = async (izinId: number, onaylandiMi: boolean, reason?: string) => {
    setAlert(null);
    setBusyLeaveId(izinId);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(`/leaves/${izinId}/evaluate`, {
        method: "PATCH",
        body: JSON.stringify({ onaylandiMi, retGerekcesi: reason }),
      });
      setAlert({ type: "success", rule: "IK-09", message: res.message });
      setRejectModalId(null);
      setRetGerekcesi("");
      await Promise.all([loadLeaves(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyLeaveId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">İzin Yönetimi</h2>
        <p className="text-sm text-slate-500">
          UC-04 İzin Talebi Oluşturma & UC-05 Değerlendirme (IK-08 Çakışma, IK-09 Öz-Onay Engeli, IK-10 İptal)
        </p>
      </div>

      <AlertBanner alert={alert} onClose={() => setAlert(null)} />

      <form onSubmit={handleCreateLeave} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
          <CalendarPlus className="h-5 w-5 text-brand-700" />
          <h3 className="text-base font-semibold text-slate-800">Yeni Tam Gün İzin Talebi (IK-08)</h3>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Başlangıç Tarihi</label>
            <LatinDateTimeInput
              type="date"
              value={baslangicTarihi}
              onValueChange={(value) => setBaslangicTarihi(value)}
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Bitiş Tarihi</label>
            <LatinDateTimeInput
              type="date"
              value={bitisTarihi}
              onValueChange={(value) => setBitisTarihi(value)}
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">İzin Türü</label>
            <select
              value={izinTuru}
              onChange={(e) => {
                setIzinTuru(e.target.value as IzinTuru);
                setAlert((prev) => (prev?.type === "error" && prev.rule === "IK-08" ? null : prev));
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value={IzinTuru.YILLIK}>Yıllık İzin</option>
              <option value={IzinTuru.MAZERET}>Mazeret İzni</option>
              <option value={IzinTuru.SAGLIK}>Sağlık / Rapor İzni</option>
              <option value={IzinTuru.UCRETSIZ}>Ücretsiz İzin</option>
            </select>
          </div>
          <div>
            <label htmlFor="leave-aciklama" className="mb-1 block text-xs font-semibold text-slate-600">
              {isAciklamaZorunlu ? (
                <>
                  Açıklama <span className="text-rose-600">*</span>
                </>
              ) : (
                "Açıklama"
              )}
            </label>
            <input
              id="leave-aciklama"
              type="text"
              value={aciklama}
              onChange={(e) => setAciklama(e.target.value)}
              placeholder={aciklamaPlaceholder}
              required={isAciklamaZorunlu}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
            />
            {isAciklamaZorunlu && (
              <p className="mt-1 text-[11px] text-amber-700">
                Rapor / mazeret izinleri için en az 3 karakter açıklama zorunludur.
              </p>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="mt-4 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
        >
          {submitting ? "Gönderiliyor..." : "İzin Talebi Gönder"}
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-base font-semibold text-slate-800">Kişisel İzin Taleplerim (IK-02 / IK-10)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2.5">Tarih Aralığı</th>
                <th className="px-3 py-2.5">Tür</th>
                <th className="px-3 py-2.5">Açıklama</th>
                <th className="px-3 py-2.5">Durum</th>
                <th className="px-3 py-2.5">Ret Gerekçesi</th>
                <th className="px-3 py-2.5">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ownLeaves.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                    Kayıt bulunamadı.
                  </td>
                </tr>
              ) : (
                ownLeaves.map((izin) => (
                  <tr key={izin.izinId} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-medium">
                      {izin.baslangicTarihi.slice(0, 10)} → {izin.bitisTarihi.slice(0, 10)}
                    </td>
                    <td className="px-3 py-2.5">{izin.izinTuru}</td>
                    <td className="px-3 py-2.5 text-slate-600">{izin.aciklama || "-"}</td>
                    <td className="px-3 py-2.5">
                      <StatusBadge value={izin.durum} />
                    </td>
                    <td className="px-3 py-2.5 text-rose-700">{izin.retGerekcesi || "-"}</td>
                    <td className="px-3 py-2.5">
                      {izin.durum === IzinDurumu.BEKLIYOR ? (
                        <button
                          type="button"
                          disabled={busyLeaveId === izin.izinId}
                          onClick={() => handleCancelLeave(izin.izinId)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          {busyLeaveId === izin.izinId ? "İptal Ediliyor..." : "İptal Et"}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isManagerOrAdmin && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-base font-semibold text-slate-800">
            {user?.rol === Rol.SISTEM_YONETICISI
              ? "Tüm Şirket İzin Talepleri (IK-09)"
              : "Departman İzin Talepleri (UC-05 / IK-02)"}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Çalışan</th>
                  <th className="px-3 py-2.5">Departman</th>
                  <th className="px-3 py-2.5">Tarih Aralığı</th>
                  <th className="px-3 py-2.5">Tür</th>
                  <th className="px-3 py-2.5">Durum</th>
                  <th className="px-3 py-2.5">Karar / İptal Onayı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingApprovals.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                      Kayıt bulunamadı.
                    </td>
                  </tr>
                ) : (
                  pendingApprovals.map((izin) => (
                    <tr key={izin.izinId} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-medium">
                        {izin.calisan?.ad} {izin.calisan?.soyad}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{izin.calisan?.departman?.departmanAdi ?? "-"}</td>
                      <td className="px-3 py-2.5">
                        {izin.baslangicTarihi.slice(0, 10)} → {izin.bitisTarihi.slice(0, 10)}
                      </td>
                      <td className="px-3 py-2.5">{izin.izinTuru}</td>
                      <td className="px-3 py-2.5">
                        <StatusBadge value={izin.durum} />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {izin.durum === IzinDurumu.BEKLIYOR && (
                            <>
                              <button
                                type="button"
                                disabled={busyLeaveId === izin.izinId}
                                onClick={() => handleEvaluate(izin.izinId, true)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Onayla
                              </button>
                              <button
                                type="button"
                                disabled={busyLeaveId === izin.izinId}
                                onClick={() => {
                                  setAlert(null);
                                  setRejectModalId(izin.izinId);
                                  setRetGerekcesi("");
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                              >
                                <X className="h-3.5 w-3.5" />
                                Reddet
                              </button>
                            </>
                          )}
                          {izin.durum === IzinDurumu.ONAYLANDI && (
                            <button
                              type="button"
                              disabled={busyLeaveId === izin.izinId}
                              onClick={() => handleCancelLeave(izin.izinId)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                            >
                              <ShieldBan className="h-3.5 w-3.5" />
                              Onaylı İzni İptal Et (IK-10)
                            </button>
                          )}
                          {izin.durum !== IzinDurumu.BEKLIYOR && izin.durum !== IzinDurumu.ONAYLANDI && (
                            <span className="text-xs text-slate-400">İşlem Tamamlandı</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {rejectModalId !== null && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">İzin Talebini Reddet (IK-09)</h3>
            <p className="mt-1 text-xs text-slate-500">
              Kural IK-09 gereği izin talebi reddedilirken ret gerekçesi yazılması zorunludur.
            </p>
            <div className="mt-3">
              <AlertBanner alert={alert} onClose={() => setAlert(null)} />
            </div>
            <textarea
              rows={3}
              value={retGerekcesi}
              onChange={(e) => setRetGerekcesi(e.target.value)}
              placeholder="Ret gerekçesini yazınız..."
              className="mt-3 w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-brand-700 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyLeaveId === rejectModalId}
                onClick={() => setRejectModalId(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={busyLeaveId === rejectModalId}
                onClick={() => handleEvaluate(rejectModalId, false, retGerekcesi)}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {busyLeaveId === rejectModalId ? "Kaydediliyor..." : "Reddi Onayla"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
