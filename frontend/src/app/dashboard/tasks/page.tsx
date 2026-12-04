"use client";
// Youssef AYOUBI - 230404906 (UC-06 Gorev Olusturma/Atama, UC-07 Durum Guncelleme - IK-11, IK-12)
// Ahmad Alamin - 230404933 (UC-08 Gorev Inceleme, Onaylama ve Duzeltme Isteme - IK-12)
import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle, ClipboardList, History, PlusCircle, Send, UserPlus, XCircle } from "lucide-react";
import { AlertBanner } from "@/components/common/AlertBanner";
import { LatinDateTimeInput } from "@/components/common/LatinInput";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, toAlertError } from "@/services/api";
import { AlertState, Departman, Gorev, GorevDurumu, GorevGecmisi, Kullanici, Oncelik, Rol } from "@/types/domain";

interface TasksResponse {
  success: boolean;
  gorevler: Gorev[];
  departmanlar: Departman[];
  calisanlar: Kullanici[];
}

export default function TasksPage() {
  const { user, refreshProfile } = useAuth();
  const [gorevler, setGorevler] = useState<Gorev[]>([]);
  const [departmanlar, setDepartmanlar] = useState<Departman[]>([]);
  const [calisanlar, setCalisanlar] = useState<Kullanici[]>([]);
  const [alert, setAlert] = useState<AlertState | null>(null);

  // Yeni gorev formu
  const [baslik, setBaslik] = useState("");
  const [aciklama, setAciklama] = useState("");
  const [oncelik, setOncelik] = useState<Oncelik>(Oncelik.ORTA);
  const [sonTeslimTarihi, setSonTeslimTarihi] = useState("2026-12-30");
  const [hedefDepartmanId, setHedefDepartmanId] = useState<string>("");
  const [secilenAtama, setSecilenAtama] = useState<Record<number, string>>({});
  const [creating, setCreating] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<number | null>(null);

  // Modallar: Duzeltme isteme & Gecmis goruntuleme
  const [revisionTaskId, setRevisionTaskId] = useState<number | null>(null);
  const [retGerekcesi, setRetGerekcesi] = useState("");
  const [historyModal, setHistoryModal] = useState<{ baslik: string; gecmis: GorevGecmisi[] } | null>(null);

  const canAssign = user?.rol === Rol.DEPARTMAN_YONETICISI || user?.rol === Rol.SISTEM_YONETICISI;

  const loadTasks = useCallback(async () => {
    try {
      const res = await apiRequest<TasksResponse>("/tasks");
      setGorevler(res.gorevler);
      setDepartmanlar(res.departmanlar);
      setCalisanlar(res.calisanlar);
      if (res.departmanlar.length > 0) {
        setHedefDepartmanId(
          (prev) => prev || String(user?.yonetilenDepartmanId ?? user?.departmanId ?? res.departmanlar[0].departmanId)
        );
      }
    } catch (err) {
      setAlert(toAlertError(err));
    }
  }, [user?.departmanId, user?.yonetilenDepartmanId]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  // İK-11: Görev yalnızca Departman Yöneticisi (kendi departmanı) veya Sistem Yöneticisi tarafından oluşturulur.
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    setCreating(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>("/tasks", {
        method: "POST",
        body: JSON.stringify({
          baslik,
          aciklama,
          oncelik,
          sonTeslimTarihi,
          hedefDepartmanId: Number(hedefDepartmanId),
        }),
      });
      setAlert({ type: "success", rule: "UC-06", message: res.message });
      setBaslik("");
      setAciklama("");
      await Promise.all([loadTasks(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setCreating(false);
    }
  };

  // İK-11: Görev yalnızca hedef departmandaki aktif çalışana atanabilir.
  const handleAssign = async (gorevId: number) => {
    setAlert(null);
    const calisanId = Number(secilenAtama[gorevId]);
    if (!calisanId) {
      setAlert({ type: "error", rule: "IK-11", message: "Lütfen atanacak bir çalışan seçin." });
      return;
    }
    setBusyTaskId(gorevId);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(`/tasks/${gorevId}/assign`, {
        method: "PATCH",
        body: JSON.stringify({ atananCalisanId: calisanId }),
      });
      setAlert({ type: "success", rule: "IK-11", message: res.message });
      setSecilenAtama((prev) => ({ ...prev, [gorevId]: "" }));
      await Promise.all([loadTasks(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyTaskId(null);
    }
  };

  // İK-12: Çalışan görevi doğrudan TAMAMLANDI yapamaz; inceleme sürecine gönderir.
  const handleStatusChange = async (gorevId: number, yeniDurum: GorevDurumu) => {
    setAlert(null);
    setBusyTaskId(gorevId);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(`/tasks/${gorevId}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          yeniDurum,
          yorum:
            yeniDurum === GorevDurumu.INCELEME_BEKLIYOR
              ? "Çalışma tamamlandı, incelemeye gönderildi."
              : "Görev üzerinde çalışılmaya başlandı.",
        }),
      });
      setAlert({ type: "success", rule: "IK-12", message: res.message });
      await Promise.all([loadTasks(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyTaskId(null);
    }
  };

  // İK-12: Yalnızca inceleme sorumlusu görevi onaylar veya zorunlu gerekçe ile düzeltme ister.
  const handleReview = async (gorevId: number, onaylandiMi: boolean, reason?: string) => {
    setAlert(null);
    setBusyTaskId(gorevId);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(`/tasks/${gorevId}/review`, {
        method: "PATCH",
        body: JSON.stringify({
          onaylandiMi,
          retGerekcesi: reason,
          aciklama: onaylandiMi ? "İnceleme sonucu onaylandı." : undefined,
        }),
      });
      setAlert({ type: "success", rule: "IK-12", message: res.message });
      setRevisionTaskId(null);
      setRetGerekcesi("");
      await Promise.all([loadTasks(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyTaskId(null);
    }
  };

  const openHistory = async (gorev: Gorev) => {
    try {
      const res = await apiRequest<{ success: boolean; gecmis: GorevGecmisi[] }>(`/tasks/${gorev.gorevId}/history`);
      setHistoryModal({ baslik: gorev.baslik, gecmis: res.gecmis });
    } catch (err) {
      setAlert(toAlertError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Görev Panosu ve Yaşam Döngüsü</h2>
        <p className="text-sm text-slate-500">
          UC-06 Görev Oluştur/Ata • UC-07 Durum Güncelle • UC-08 İncele ve Onayla (IK-11, IK-12)
        </p>
      </div>

      <AlertBanner alert={alert} onClose={() => setAlert(null)} />

      {/* UC-06 / IK-11: Gorev olusturma yalnizca Departman Yoneticisi ve Sistem Yoneticisine aciktir */}
      {canAssign && (
        <form onSubmit={handleCreateTask} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
            <PlusCircle className="h-5 w-5 text-brand-700" />
            <h3 className="text-base font-semibold text-slate-800">Yeni Görev Oluştur (UC-06)</h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">Görev Başlığı</label>
              <input
                type="text"
                value={baslik}
                onChange={(e) => setBaslik(e.target.value)}
                placeholder="Örn: Haftalık Güvenlik Denetimi"
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Hedef Departman</label>
              <select
                value={hedefDepartmanId}
                onChange={(e) => setHedefDepartmanId(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {departmanlar.map((d) => (
                  <option key={d.departmanId} value={d.departmanId}>
                    {d.departmanAdi}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Öncelik</label>
              <select
                value={oncelik}
                onChange={(e) => setOncelik(e.target.value as Oncelik)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value={Oncelik.DUSUK}>Düşük</option>
                <option value={Oncelik.ORTA}>Orta</option>
                <option value={Oncelik.YUKSEK}>Yüksek</option>
                <option value={Oncelik.ACIL}>Acil</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Son Teslim Tarihi</label>
              <LatinDateTimeInput
                type="date"
                value={sonTeslimTarihi}
                onValueChange={(value) => setSonTeslimTarihi(value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="mt-3">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Açıklama</label>
            <input
              type="text"
              value={aciklama}
              onChange={(e) => setAciklama(e.target.value)}
              placeholder="Görev kapsamı ve beklentiler"
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="mt-4 rounded-xl bg-brand-700 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
          >
            {creating ? "Oluşturuluyor..." : "Görevi Oluştur"}
          </button>
        </form>
      )}

      <div className="space-y-4">
        {gorevler.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            <ClipboardList className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            Görüntülenecek görev kaydı bulunamadı.
          </div>
        ) : (
          gorevler.map((g) => {
            const isAssignedToMe = g.atananCalisanId === user?.kullaniciId;
            const isReviewer =
              g.incelemeSorumlusuId === user?.kullaniciId && g.atananCalisanId !== user?.kullaniciId;
            const canEmployeeMove =
              isAssignedToMe &&
              (g.durum === GorevDurumu.ATANDI ||
                g.durum === GorevDurumu.DEVAM_EDIYOR ||
                g.durum === GorevDurumu.DUZELTME_ISTENDI);

            return (
              <div key={g.gorevId} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-bold text-slate-900">
                        #{g.gorevId} • {g.baslik}
                      </h4>
                      <StatusBadge value={g.durum} />
                      <StatusBadge value={g.oncelik} />
                    </div>
                    <p className="text-sm text-slate-600">{g.aciklama}</p>
                    <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-500">
                      <span>Departman: {g.hedefDepartman?.departmanAdi ?? "-"}</span>
                      <span>
                        Atanan:{" "}
                        <strong className="text-slate-700">
                          {g.atananCalisan ? `${g.atananCalisan.ad} ${g.atananCalisan.soyad}` : "Atanmadı"}
                        </strong>
                      </span>
                      <span>
                        İnceleme Sorumlusu:{" "}
                        <strong className="text-slate-700">
                          {g.incelemeSorumlusu?.ad} {g.incelemeSorumlusu?.soyad}
                        </strong>
                      </span>
                      <span>Son Teslim: {g.sonTeslimTarihi.slice(0, 10)}</span>
                    </div>
                    {g.retGerekcesi && (
                      <p className="mt-1 rounded-lg bg-orange-50 px-3 py-1.5 text-xs font-medium text-orange-800">
                        Son Düzeltme Gerekçesi: {g.retGerekcesi}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openHistory(g)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <History className="h-3.5 w-3.5" />
                    Geçmiş ({g.gecmis?.length ?? 0})
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  {/* UC-06 / IK-11: Yonetici departman calisanina gorevi atar */}
                  {canAssign && g.durum !== GorevDurumu.TAMAMLANDI && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={secilenAtama[g.gorevId] ?? ""}
                        onChange={(e) => setSecilenAtama((prev) => ({ ...prev, [g.gorevId]: e.target.value }))}
                        className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                      >
                        <option value="">Çalışan seç (IK-11)...</option>
                        {calisanlar.map((c) => (
                          <option key={c.kullaniciId} value={c.kullaniciId}>
                            {c.ad} {c.soyad} ({c.rol}) {!c.aktifMi ? "[PASİF]" : ""}{" "}
                            {c.departmanId !== g.hedefDepartmanId ? "[Farklı Dept]" : ""}{" "}
                            {c.kullaniciId === g.incelemeSorumlusuId ? "[İnceleme Sorumlusu]" : ""}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busyTaskId === g.gorevId}
                        onClick={() => handleAssign(g.gorevId)}
                        className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Ata
                      </button>
                    </div>
                  )}

                  {/* UC-07 / IK-12: Atanan calisan durum gunceller */}
                  {canEmployeeMove && (
                    <div className="flex flex-wrap items-center gap-2">
                      {g.durum !== GorevDurumu.DEVAM_EDIYOR && (
                        <button
                          type="button"
                          disabled={busyTaskId === g.gorevId}
                          onClick={() => handleStatusChange(g.gorevId, GorevDurumu.DEVAM_EDIYOR)}
                          className="rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                        >
                          Devam Ediyor Yap
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyTaskId === g.gorevId}
                        onClick={() => handleStatusChange(g.gorevId, GorevDurumu.INCELEME_BEKLIYOR)}
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        İncelemeye Gönder
                      </button>
                      <button
                        type="button"
                        disabled={busyTaskId === g.gorevId}
                        onClick={() => handleStatusChange(g.gorevId, GorevDurumu.TAMAMLANDI)}
                        className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        title="IK-12 geregi calisan gorevi dogrudan TAMAMLANDI yapamaz"
                      >
                        Doğrudan TAMAMLANDI Dene (IK-12)
                      </button>
                    </div>
                  )}

                  {/* UC-08 / IK-12: Inceleme sorumlusu onaylar veya duzeltme ister */}
                  {g.durum === GorevDurumu.INCELEME_BEKLIYOR && isReviewer && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyTaskId === g.gorevId}
                        onClick={() => handleReview(g.gorevId, true)}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle className="h-3.5 w-3.5" />
                        Onayla (TAMAMLANDI)
                      </button>
                      <button
                        type="button"
                        disabled={busyTaskId === g.gorevId}
                        onClick={() => {
                          setAlert(null);
                          setRevisionTaskId(g.gorevId);
                          setRetGerekcesi("");
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Düzeltme İste
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {revisionTaskId !== null && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">Görev İçin Düzeltme İste (IK-12)</h3>
            <p className="mt-1 text-xs text-slate-500">
              Kural IK-12 gereği inceleme sorumlusu düzeltme isterken ret gerekçesi girmek zorundadır.
            </p>
            <div className="mt-3">
              <AlertBanner alert={alert} onClose={() => setAlert(null)} />
            </div>
            <textarea
              rows={3}
              value={retGerekcesi}
              onChange={(e) => setRetGerekcesi(e.target.value)}
              placeholder="Eksik veya hatalı kısımları açıklayınız..."
              className="mt-3 w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-brand-700 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyTaskId === revisionTaskId}
                onClick={() => setRevisionTaskId(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={busyTaskId === revisionTaskId}
                onClick={() => handleReview(revisionTaskId, false, retGerekcesi)}
                className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                {busyTaskId === revisionTaskId ? "Gönderiliyor..." : "Düzeltmeye Gönder"}
              </button>
            </div>
          </div>
        </div>
      )}

      {historyModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">Görev Geçmişi: {historyModal.baslik}</h3>
            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
              {historyModal.gecmis.map((item) => (
                <div key={item.gecmisId} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between font-semibold text-slate-800">
                    <span>
                      {item.oncekiDurum ?? "-"} → {item.yeniDurum}
                    </span>
                    <span className="text-slate-500">
                      {new Date(item.islemZamani).toLocaleString("tr-TR-u-nu-latn", { timeZone: "Europe/Istanbul" })}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-700">{item.yorum}</p>
                  <p className="mt-1 text-slate-500">
                    İşlem Yapan: {item.islemYapan?.ad} {item.islemYapan?.soyad}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setHistoryModal(null)}
                className="rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
