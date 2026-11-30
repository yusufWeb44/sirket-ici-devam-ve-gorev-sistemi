"use client";
// Youssef AYOUBI - 230404906 (UC-06 Gorev Olusturma/Atama, UC-07 Durum Guncelleme - IK-11, IK-12)
// Ahmad Alamin - 230404933 (UC-08 Gorev Inceleme, Onaylama ve Duzeltme Isteme - IK-12)
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import {
  AlertTriangle,
  ArrowDownUp,
  Building2,
  Calendar,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  History,
  Play,
  PlusCircle,
  Search,
  Send,
  ShieldAlert,
  User,
  UserCheck,
  UserPlus,
  X,
  XCircle,
} from "lucide-react";
import { AlertBanner } from "@/components/common/AlertBanner";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, toAlertError } from "@/services/api";
import {
  AlertState,
  Departman,
  Gorev,
  GorevDurumu,
  GorevGecmisi,
  Kullanici,
  Oncelik,
  Rol,
} from "@/types/domain";

gsap.registerPlugin(useGSAP);

interface TasksResponse {
  success: boolean;
  gorevler: Gorev[];
  departmanlar: Departman[];
  calisanlar: Kullanici[];
}

type DueSortOption = "DEFAULT" | "DUE_ASC" | "DUE_DESC";

interface KanbanColumnConfig {
  key: "ATANDI" | "DEVAM_EDIYOR" | "INCELEME_BEKLIYOR" | "TAMAMLANDI";
  title: string;
  subtitle: string;
  topBorderClass: string;
  countBadgeClass: string;
  statuses: GorevDurumu[];
}

const KANBAN_COLUMNS: KanbanColumnConfig[] = [
  {
    key: "ATANDI",
    title: "Atandı",
    subtitle: "Yeni & Atanan görevler",
    topBorderClass: "border-t-2 border-t-[#354FDE]",
    countBadgeClass: "bg-[#EEF2FF] text-[#2940C4]",
    statuses: [GorevDurumu.YENI, GorevDurumu.ATANDI],
  },
  {
    key: "DEVAM_EDIYOR",
    title: "Devam ediyor",
    subtitle: "Aktif & Düzeltme istenen",
    topBorderClass: "border-t-2 border-t-indigo-500",
    countBadgeClass: "bg-indigo-50 text-indigo-700",
    statuses: [GorevDurumu.DEVAM_EDIYOR, GorevDurumu.DUZELTME_ISTENDI],
  },
  {
    key: "INCELEME_BEKLIYOR",
    title: "İnceleme bekliyor",
    subtitle: "Yönetici onayı bekleniyor",
    topBorderClass: "border-t-2 border-t-amber-500",
    countBadgeClass: "bg-[#FFF3DB] text-[#855000]",
    statuses: [GorevDurumu.INCELEME_BEKLIYOR],
  },
  {
    key: "TAMAMLANDI",
    title: "Tamamlandı",
    subtitle: "Onaylanan görevler",
    topBorderClass: "border-t-2 border-t-emerald-500",
    countBadgeClass: "bg-[#E7F7EE] text-[#126348]",
    statuses: [GorevDurumu.TAMAMLANDI],
  },
];

const DURUM_LABELS: Record<GorevDurumu, string> = {
  [GorevDurumu.YENI]: "Yeni",
  [GorevDurumu.ATANDI]: "Atandı",
  [GorevDurumu.DEVAM_EDIYOR]: "Devam Ediyor",
  [GorevDurumu.INCELEME_BEKLIYOR]: "İnceleme Bekliyor",
  [GorevDurumu.DUZELTME_ISTENDI]: "Düzeltme İstendi",
  [GorevDurumu.TAMAMLANDI]: "Tamamlandı",
};

function formatDateShort(dateStr?: string | null): string {
  if (!dateStr) return "-";
  const parts = dateStr.slice(0, 10).split("-");
  if (parts.length !== 3) return dateStr.slice(0, 10);
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export default function TasksPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { user, refreshProfile } = useAuth();
  const [gorevler, setGorevler] = useState<Gorev[]>([]);
  const [departmanlar, setDepartmanlar] = useState<Departman[]>([]);
  const [calisanlar, setCalisanlar] = useState<Kullanici[]>([]);
  const [alert, setAlert] = useState<AlertState | null>(null);

  // Arama, filtreleme ve siralama
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [dueSort, setDueSort] = useState<DueSortOption>("DEFAULT");

  // Yeni gorev formu (UC-06)
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [baslik, setBaslik] = useState("");
  const [aciklama, setAciklama] = useState("");
  const [oncelik, setOncelik] = useState<Oncelik>(Oncelik.ORTA);
  const [sonTeslimTarihi, setSonTeslimTarihi] = useState("2026-12-30");
  const [hedefDepartmanId, setHedefDepartmanId] = useState<string>("");
  const [secilenAtama, setSecilenAtama] = useState<Record<number, string>>({});
  const [statusComment, setStatusComment] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<number | null>(null);

  // Secili gorev ve alt panel gecmisi
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<GorevGecmisi[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Duzeltme isteme modali (IK-12)
  const [revisionTaskId, setRevisionTaskId] = useState<number | null>(null);
  const [retGerekcesi, setRetGerekcesi] = useState("");

  useGSAP(
    () => {
      gsap.from(".task-reveal", {
        y: 14,
        autoAlpha: 0,
        duration: 0.55,
        stagger: 0.06,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });
    },
    { scope: containerRef }
  );

  const canAssign = user?.rol === Rol.DEPARTMAN_YONETICISI || user?.rol === Rol.SISTEM_YONETICISI;

  const loadTasks = useCallback(async () => {
    try {
      const res = await apiRequest<TasksResponse>("/tasks");
      setGorevler(res.gorevler);
      setDepartmanlar(res.departmanlar);
      setCalisanlar(res.calisanlar);
      if (res.departmanlar.length > 0) {
        setHedefDepartmanId((prev) => prev || String(user?.departmanId ?? res.departmanlar[0].departmanId));
      }
    } catch (err) {
      setAlert(toAlertError(err));
    }
  }, [user?.departmanId]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const openHistory = useCallback(async (gorev: Gorev) => {
    setSelectedTaskId(gorev.gorevId);
    setLoadingHistory(true);
    try {
      const res = await apiRequest<{ success: boolean; gecmis: GorevGecmisi[] }>(
        `/tasks/${gorev.gorevId}/history`
      );
      setSelectedHistory(res.gecmis);
    } catch (err) {
      setSelectedHistory(gorev.gecmis ?? []);
      setAlert(toAlertError(err));
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  // Filtrelenmis ve siralanmis gorevler
  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    const list = gorevler.filter((g) => {
      if (statusFilter !== "ALL" && g.durum !== statusFilter) return false;
      if (priorityFilter !== "ALL" && g.oncelik !== priorityFilter) return false;
      if (q) {
        const haystack = `${g.baslik} ${g.aciklama} #G-${g.gorevId} ${g.hedefDepartman?.departmanAdi ?? ""}`.toLocaleLowerCase("tr-TR");
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (dueSort === "DUE_ASC") {
      return [...list].sort((a, b) => a.sonTeslimTarihi.localeCompare(b.sonTeslimTarihi));
    }
    if (dueSort === "DUE_DESC") {
      return [...list].sort((a, b) => b.sonTeslimTarihi.localeCompare(a.sonTeslimTarihi));
    }
    return list;
  }, [gorevler, searchQuery, statusFilter, priorityFilter, dueSort]);

  const selectedTask = useMemo(() => {
    if (filteredTasks.length === 0) return null;
    return filteredTasks.find((g) => g.gorevId === selectedTaskId) ?? filteredTasks[0];
  }, [filteredTasks, selectedTaskId]);

  // Ilk secilen veya degisen gorevin gecmisini otomatik yukle
  useEffect(() => {
    if (!selectedTask) {
      setSelectedHistory([]);
      return;
    }
    if (selectedTask.gorevId !== selectedTaskId) {
      void openHistory(selectedTask);
    }
  }, [selectedTask, selectedTaskId, openHistory]);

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
      setShowCreateForm(false);
      await Promise.all([loadTasks(), refreshProfile()]);
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setCreating(false);
    }
  };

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
      if (selectedTask && selectedTask.gorevId === gorevId) {
        await openHistory(selectedTask);
      }
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleStatusChange = async (gorevId: number, yeniDurum: GorevDurumu) => {
    setAlert(null);
    setBusyTaskId(gorevId);
    const trimmedComment = statusComment.trim();
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(`/tasks/${gorevId}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          yeniDurum,
          yorum:
            trimmedComment ||
            (yeniDurum === GorevDurumu.INCELEME_BEKLIYOR
              ? "Çalışma tamamlandı, incelemeye gönderildi."
              : "Görev üzerinde çalışılmaya başlandı."),
        }),
      });
      setAlert({ type: "success", rule: "IK-12", message: res.message });
      setStatusComment("");
      await Promise.all([loadTasks(), refreshProfile()]);
      if (selectedTask && selectedTask.gorevId === gorevId) {
        await openHistory(selectedTask);
      }
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyTaskId(null);
    }
  };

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
      if (selectedTask && selectedTask.gorevId === gorevId) {
        await openHistory(selectedTask);
      }
    } catch (err) {
      setAlert(toAlertError(err));
    } finally {
      setBusyTaskId(null);
    }
  };

  const isSelectedAssignedToMe = selectedTask ? selectedTask.atananCalisanId === user?.kullaniciId : false;
  const isSelectedReviewer = selectedTask ? selectedTask.incelemeSorumlusuId === user?.kullaniciId : false;
  const canEmployeeMoveSelected = Boolean(
    selectedTask &&
      isSelectedAssignedToMe &&
      (selectedTask.durum === GorevDurumu.ATANDI ||
        selectedTask.durum === GorevDurumu.DEVAM_EDIYOR ||
        selectedTask.durum === GorevDurumu.DUZELTME_ISTENDI)
  );

  const displayedHistory =
    selectedHistory.length > 0 ? selectedHistory : (selectedTask?.gecmis ?? []);

  return (
    <div ref={containerRef} className="space-y-5 text-[#172347]">
      {/* Sayfa Basligi */}
      <header className="task-reveal flex flex-col gap-3 border-b border-[#E0E7F2] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-widest text-[#5B6B8C]">
            {canAssign ? "S06 & S11 // GÖREV VE İNCELEME PANOSU" : "S06 // KİŞİSEL GÖREV PANOSU"}
          </p>
          <h1 className="text-[27px] font-semibold tracking-tight text-[#172347]">
            {canAssign ? "Görevlerim & Görev İncelemeleri" : "Görevlerim"}
          </h1>
          <p className="max-w-[65ch] text-xs leading-relaxed text-[#5B6B8C]">
            Görev atama, durum akışı, yönetici inceleme onayı ve yaşam döngüsü geçmişi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded border border-[#E0E7F2] bg-white px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#5B6B8C]">
              UC-06
            </span>
            <span className="rounded border border-[#E0E7F2] bg-white px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#5B6B8C]">
              IK-11
            </span>
            <span className="rounded border border-[#E0E7F2] bg-white px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#5B6B8C]">
              IK-12
            </span>
          </div>

          {canAssign && (
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#354FDE] px-3.5 py-2 text-xs font-medium text-white shadow-sm transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#2940C4] active:scale-[0.98]"
            >
              <PlusCircle size={15} strokeWidth={1.5} />
              <span>Yeni Görev</span>
              {showCreateForm ? (
                <ChevronUp size={14} strokeWidth={1.5} />
              ) : (
                <ChevronDown size={14} strokeWidth={1.5} />
              )}
            </button>
          )}
        </div>
      </header>

      {/* Kural geri bildirimi (Sayfa seviyesi AlertBanner) */}
      <AlertBanner alert={alert} onClose={() => setAlert(null)} />

      {/* Yeni Gorev Olusturma Formu (UC-06 — Yonetici & Admin) */}
      {canAssign && showCreateForm && (
        <form
          onSubmit={handleCreateTask}
          className="rounded-2xl border border-[#E0E7F2] bg-white p-5 shadow-[0_1px_2px_rgba(23,35,71,0.03),0_8px_16px_-4px_rgba(23,35,71,0.04)]"
        >
          <div className="mb-4 flex items-center justify-between border-b border-[#E0E7F2]/70 pb-3">
            <div className="flex items-center gap-2">
              <PlusCircle size={18} strokeWidth={1.5} className="text-[#354FDE]" />
              <h3 className="text-[15px] font-semibold text-[#172347]">Yeni Görev Oluştur</h3>
            </div>
            <span className="rounded border border-[#E0E7F2] bg-[#F5F7FC] px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#5B6B8C]">
              UC-06
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#5B6B8C]">Görev Başlığı</label>
              <input
                type="text"
                value={baslik}
                onChange={(e) => setBaslik(e.target.value)}
                placeholder="Örn: Haftalık Güvenlik Denetimi"
                required
                className="w-full rounded-[7px] border border-[#E0E7F2] bg-[#F8FAFE] px-3 py-2 text-xs text-[#172347] transition-colors focus:border-[#354FDE] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5B6B8C]">Hedef Departman</label>
              <select
                value={hedefDepartmanId}
                onChange={(e) => setHedefDepartmanId(e.target.value)}
                required
                className="w-full rounded-[7px] border border-[#E0E7F2] bg-[#F8FAFE] px-3 py-2 text-xs text-[#172347] transition-colors focus:border-[#354FDE] focus:bg-white focus:outline-none"
              >
                {departmanlar.map((d) => (
                  <option key={d.departmanId} value={d.departmanId}>
                    {d.departmanAdi}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5B6B8C]">Öncelik</label>
              <select
                value={oncelik}
                onChange={(e) => setOncelik(e.target.value as Oncelik)}
                className="w-full rounded-[7px] border border-[#E0E7F2] bg-[#F8FAFE] px-3 py-2 text-xs text-[#172347] transition-colors focus:border-[#354FDE] focus:bg-white focus:outline-none"
              >
                <option value={Oncelik.DUSUK}>Düşük</option>
                <option value={Oncelik.ORTA}>Orta</option>
                <option value={Oncelik.YUKSEK}>Yüksek</option>
                <option value={Oncelik.ACIL}>Acil</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5B6B8C]">Son Teslim Tarihi</label>
              <input
                type="date"
                value={sonTeslimTarihi}
                onChange={(e) => setSonTeslimTarihi(e.target.value)}
                required
                className="w-full rounded-[7px] border border-[#E0E7F2] bg-[#F8FAFE] px-3 py-2 text-xs text-[#172347] tabular-nums transition-colors focus:border-[#354FDE] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3">
            <label className="mb-1 block text-xs font-medium text-[#5B6B8C]">Açıklama</label>
            <input
              type="text"
              value={aciklama}
              onChange={(e) => setAciklama(e.target.value)}
              placeholder="Görev kapsamı ve beklentiler"
              required
              className="w-full rounded-[7px] border border-[#E0E7F2] bg-[#F8FAFE] px-3 py-2 text-xs text-[#172347] transition-colors focus:border-[#354FDE] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-[7px] border border-[#E0E7F2] bg-white px-4 py-2 text-xs font-medium text-[#5B6B8C] hover:bg-[#F5F7FC]"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#354FDE] px-4 py-2 text-xs font-medium text-white shadow-sm transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#2940C4] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <PlusCircle size={15} strokeWidth={1.5} />
              {creating ? "Oluşturuluyor..." : "Görevi Oluştur"}
            </button>
          </div>
        </form>
      )}

      {/* Arama ve Filtreleme Cubugu */}
      <section className="task-reveal rounded-2xl border border-[#E0E7F2] bg-white p-3.5 shadow-[0_1px_2px_rgba(23,35,71,0.03),0_4px_12px_-4px_rgba(23,35,71,0.04)]">
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search
              size={15}
              strokeWidth={1.5}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6B8C]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Görevlerde ara..."
              className="w-full rounded-[7px] border border-[#E0E7F2] bg-[#F8FAFE] py-2 pl-9 pr-3 text-xs text-[#172347] transition-colors focus:border-[#354FDE] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Durum filtresi"
              className="w-full rounded-[7px] border border-[#E0E7F2] bg-[#F8FAFE] px-3 py-2 text-xs text-[#172347] transition-colors focus:border-[#354FDE] focus:bg-white focus:outline-none"
            >
              <option value="ALL">Bütün durumlar</option>
              <option value={GorevDurumu.YENI}>Yeni</option>
              <option value={GorevDurumu.ATANDI}>Atandı</option>
              <option value={GorevDurumu.DEVAM_EDIYOR}>Devam Ediyor</option>
              <option value={GorevDurumu.DUZELTME_ISTENDI}>Düzeltme İstendi</option>
              <option value={GorevDurumu.INCELEME_BEKLIYOR}>İnceleme Bekliyor</option>
              <option value={GorevDurumu.TAMAMLANDI}>Tamamlandı</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              aria-label="Öncelik filtresi"
              className="w-full rounded-[7px] border border-[#E0E7F2] bg-[#F8FAFE] px-3 py-2 text-xs text-[#172347] transition-colors focus:border-[#354FDE] focus:bg-white focus:outline-none"
            >
              <option value="ALL">Tüm öncelikler</option>
              <option value={Oncelik.DUSUK}>Düşük</option>
              <option value={Oncelik.ORTA}>Orta</option>
              <option value={Oncelik.YUKSEK}>Yüksek</option>
              <option value={Oncelik.ACIL}>Acil</option>
            </select>
          </div>

          <div className="relative md:col-span-2">
            <ArrowDownUp
              size={14}
              strokeWidth={1.5}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6B8C]"
            />
            <select
              value={dueSort}
              onChange={(e) => setDueSort(e.target.value as DueSortOption)}
              aria-label="Teslim tarihi sıralaması"
              className="w-full rounded-[7px] border border-[#E0E7F2] bg-[#F8FAFE] py-2 pl-8 pr-3 text-xs text-[#172347] transition-colors focus:border-[#354FDE] focus:bg-white focus:outline-none"
            >
              <option value="DEFAULT">Teslim tarihi</option>
              <option value="DUE_ASC">En yakın teslim</option>
              <option value="DUE_DESC">En uzak teslim</option>
            </select>
          </div>
        </div>
      </section>

      {/* 4 Sutunlu Kanban Panosu */}
      <section className="task-reveal grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {KANBAN_COLUMNS.map((column) => {
          const columnTasks = filteredTasks.filter((g) => column.statuses.includes(g.durum));

          return (
            <div
              key={column.key}
              className={`flex flex-col rounded-2xl border border-[#E0E7F2] bg-white ${column.topBorderClass} shadow-[0_1px_2px_rgba(23,35,71,0.03),0_4px_12px_-4px_rgba(23,35,71,0.04)]`}
            >
              {/* Sutun Basligi */}
              <div className="flex items-center justify-between border-b border-[#E0E7F2]/70 px-3.5 py-3">
                <div>
                  <h3 className="text-[14px] font-semibold text-[#172347]">{column.title}</h3>
                  <p className="text-[11px] text-[#5B6B8C]">{column.subtitle}</p>
                </div>
                <span
                  className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-2 font-mono text-[11px] font-semibold tabular-nums ${column.countBadgeClass}`}
                >
                  {columnTasks.length}
                </span>
              </div>

              {/* Gorev Kartlari */}
              <div className="max-h-[420px] flex-1 space-y-2.5 overflow-y-auto p-3">
                {columnTasks.length === 0 ? (
                  <div className="rounded-[11px] border border-dashed border-[#E0E7F2] bg-[#F8FAFE] px-3 py-8 text-center text-[11px] text-[#5B6B8C]">
                    Bu sütunda görev yok.
                  </div>
                ) : (
                  columnTasks.map((g) => {
                    const isSelected = selectedTask?.gorevId === g.gorevId;
                    return (
                      <button
                        key={g.gorevId}
                        type="button"
                        onClick={() => void openHistory(g)}
                        className={`w-full rounded-[11px] border p-3 text-left transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.99] ${
                          isSelected
                            ? "border-[#354FDE] bg-[#F5F7FC] shadow-sm"
                            : "border-[#E0E7F2] bg-white hover:border-[#354FDE]/40 hover:bg-[#F8FAFE]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-[#5B6B8C] tabular-nums">
                            #G-{g.gorevId}
                          </span>
                          <StatusBadge value={g.oncelik} />
                        </div>

                        <p className="mt-2 line-clamp-2 text-[13px] font-semibold leading-snug text-[#172347]">
                          {g.baslik}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {(g.durum === GorevDurumu.YENI || g.durum === GorevDurumu.DUZELTME_ISTENDI) && (
                            <StatusBadge value={g.durum} />
                          )}
                          {g.hedefDepartman?.departmanAdi && (
                            <span className="inline-flex items-center gap-1 rounded bg-[#F1F4FA] px-1.5 py-0.5 text-[10px] font-medium text-[#5B6B8C]">
                              <Building2 size={11} strokeWidth={1.5} />
                              {g.hedefDepartman.departmanAdi}
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E0E7F2]/70 pt-2 text-[11px] text-[#5B6B8C]">
                          <span className="inline-flex min-w-0 items-center gap-1 truncate">
                            <User size={12} strokeWidth={1.5} className="shrink-0" />
                            <span className="truncate">
                              {g.atananCalisan
                                ? `${g.atananCalisan.ad} ${g.atananCalisan.soyad}`
                                : "Atanmadı"}
                            </span>
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10.5px] tabular-nums">
                            <Calendar size={11} strokeWidth={1.5} />
                            {formatDateShort(g.sonTeslimTarihi)}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Alt Detay ve Gorev Gecmisi Paneli (S06 / S11) */}
      <section className="task-reveal rounded-2xl border border-[#E0E7F2] bg-white p-5 shadow-[0_1px_2px_rgba(23,35,71,0.03),0_8px_16px_-4px_rgba(23,35,71,0.04)]">
        {!selectedTask ? (
          <div className="flex flex-col items-center justify-center py-10 text-center text-[#5B6B8C]">
            <ClipboardList size={26} strokeWidth={1.5} className="mb-2 text-[#5B6B8C]/50" />
            <p className="text-sm font-medium text-[#172347]">Görüntülenecek görev seçilmedi</p>
            <p className="mt-1 text-xs">Detayları ve işlem geçmişini görmek için yukarıdan bir görev kartı seçin.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Sol (lg:col-span-8): Gorev Detaylari ve Aksiyonlar */}
            <div className="flex flex-col justify-between space-y-5 lg:col-span-8 lg:border-r lg:border-[#E0E7F2]/80 lg:pr-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E0E7F2]/70 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded border border-[#E0E7F2] bg-[#F5F7FC] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#354FDE] tabular-nums">
                        #G-{selectedTask.gorevId}
                      </span>
                      <StatusBadge value={selectedTask.durum} />
                      <StatusBadge value={selectedTask.oncelik} />
                    </div>
                    <h3 className="pt-1 text-[16px] font-semibold tracking-tight text-[#172347]">
                      {selectedTask.baslik}
                    </h3>
                  </div>

                  <span className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#E0E7F2] bg-[#F8FAFE] px-2.5 py-1 text-[11px] font-medium text-[#5B6B8C]">
                    <Building2 size={13} strokeWidth={1.5} />
                    {selectedTask.hedefDepartman?.departmanAdi ?? "-"}
                  </span>
                </div>

                {/* Tam aciklama */}
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[#5B6B8C]">Görev açıklaması</p>
                  <p className="mt-1.5 max-w-[70ch] text-[13px] leading-relaxed text-[#172347]">
                    {selectedTask.aciklama}
                  </p>
                </div>

                {/* Meta Bilgiler */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-[11px] border border-[#E0E7F2]/80 bg-[#F8FAFE] p-3">
                    <p className="font-mono text-[10px] uppercase tracking-widest text-[#5B6B8C]">Atanan / Sorumlu</p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#172347]">
                      <User size={13} strokeWidth={1.5} className="text-[#354FDE]" />
                      {selectedTask.atananCalisan
                        ? `${selectedTask.atananCalisan.ad} ${selectedTask.atananCalisan.soyad}`
                        : "Atanmadı"}
                    </p>
                  </div>

                  <div className="rounded-[11px] border border-[#E0E7F2]/80 bg-[#F8FAFE] p-3">
                    <p className="font-mono text-[10px] uppercase tracking-widest text-[#5B6B8C]">
                      Atayan / İnceleme Sorumlusu
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#172347]">
                      <UserCheck size={13} strokeWidth={1.5} className="text-[#126348]" />
                      {selectedTask.incelemeSorumlusu
                        ? `${selectedTask.incelemeSorumlusu.ad} ${selectedTask.incelemeSorumlusu.soyad}`
                        : "-"}
                    </p>
                  </div>

                  <div className="rounded-[11px] border border-[#E0E7F2]/80 bg-[#F8FAFE] p-3">
                    <p className="font-mono text-[10px] uppercase tracking-widest text-[#5B6B8C]">Teslim tarihi</p>
                    <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#172347] tabular-nums">
                      <Calendar size={13} strokeWidth={1.5} className="text-[#855000]" />
                      {formatDateShort(selectedTask.sonTeslimTarihi)}
                    </p>
                  </div>
                </div>

                {/* Duzeltme Notu / Ret Gerekcesi */}
                {selectedTask.retGerekcesi && (
                  <div className="flex items-start gap-2.5 rounded-[11px] border border-[#F5D0A9] bg-[#FFF3DB]/70 px-3.5 py-3 text-xs text-[#855000]">
                    <AlertTriangle size={15} strokeWidth={1.5} className="mt-0.5 shrink-0" />
                    <div>
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider">
                        Düzeltme Notu (IK-12):
                      </span>
                      <p className="mt-0.5 font-medium leading-relaxed">{selectedTask.retGerekcesi}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Rol ve Duruma Gore Aksiyon Alani */}
              <div className="space-y-3 border-t border-[#E0E7F2]/80 pt-4">
                {/* UC-06 / IK-11: Yonetici / Admin Gorev Atama */}
                {canAssign && selectedTask.durum !== GorevDurumu.TAMAMLANDI && (
                  <div className="flex flex-wrap items-center gap-2 rounded-[11px] border border-[#E0E7F2] bg-[#F8FAFE] p-3">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-[#5B6B8C]">
                      Atama (IK-11):
                    </span>
                    <select
                      value={secilenAtama[selectedTask.gorevId] ?? ""}
                      onChange={(e) =>
                        setSecilenAtama((prev) => ({ ...prev, [selectedTask.gorevId]: e.target.value }))
                      }
                      className="min-w-[220px] flex-1 rounded-[7px] border border-[#E0E7F2] bg-white px-3 py-1.5 text-xs text-[#172347] focus:border-[#354FDE] focus:outline-none"
                    >
                      <option value="">Çalışan seç (IK-11)...</option>
                      {calisanlar.map((c) => (
                        <option key={c.kullaniciId} value={c.kullaniciId}>
                          {c.ad} {c.soyad} ({c.rol}) {!c.aktifMi ? "[PASİF]" : ""}{" "}
                          {c.departmanId !== selectedTask.hedefDepartmanId ? "[Farklı Dept]" : ""}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busyTaskId === selectedTask.gorevId}
                      onClick={() => handleAssign(selectedTask.gorevId)}
                      className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#354FDE] px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#2940C4] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <UserPlus size={14} strokeWidth={1.5} />
                      {busyTaskId === selectedTask.gorevId ? "Atanıyor..." : "Ata"}
                    </button>
                  </div>
                )}

                {/* UC-07 / IK-12: Atanan Calisan Durum Guncelleme */}
                {canEmployeeMoveSelected && (
                  <div className="space-y-2.5 rounded-[11px] border border-[#E0E7F2] bg-[#F8FAFE] p-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#5B6B8C]">
                        Durum geçiş yorumu (isteğe bağlı)
                      </label>
                      <input
                        type="text"
                        value={statusComment}
                        onChange={(e) => setStatusComment(e.target.value)}
                        placeholder="Örn: API doğrulaması tamamlandı, incelemeye hazır."
                        className="w-full rounded-[7px] border border-[#E0E7F2] bg-white px-3 py-1.5 text-xs text-[#172347] focus:border-[#354FDE] focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedTask.durum !== GorevDurumu.DEVAM_EDIYOR && (
                        <button
                          type="button"
                          disabled={busyTaskId === selectedTask.gorevId}
                          onClick={() => handleStatusChange(selectedTask.gorevId, GorevDurumu.DEVAM_EDIYOR)}
                          className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#354FDE] px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#2940C4] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Play size={14} strokeWidth={1.5} />
                          Görevi başlat
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyTaskId === selectedTask.gorevId}
                        onClick={() => handleStatusChange(selectedTask.gorevId, GorevDurumu.INCELEME_BEKLIYOR)}
                        className="inline-flex items-center gap-1.5 rounded-[7px] bg-amber-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-amber-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Send size={14} strokeWidth={1.5} />
                        Yönetici incelemesine gönder
                      </button>
                      <button
                        type="button"
                        disabled={busyTaskId === selectedTask.gorevId}
                        onClick={() => handleStatusChange(selectedTask.gorevId, GorevDurumu.TAMAMLANDI)}
                        className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#9B3041]/30 bg-[#FFEDF0] px-3 py-1.5 text-xs font-medium text-[#9B3041] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-rose-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                        title="IK-12 gereği çalışan görevi doğrudan TAMAMLANDI yapamaz"
                      >
                        <ShieldAlert size={14} strokeWidth={1.5} />
                        Doğrudan TAMAMLANDI Dene (IK-12)
                      </button>
                    </div>
                  </div>
                )}

                {/* UC-08 / IK-12: Inceleme Sorumlusu Onay / Duzeltme */}
                {selectedTask.durum === GorevDurumu.INCELEME_BEKLIYOR && isSelectedReviewer && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[11px] border border-[#E0E7F2] bg-[#F8FAFE] p-3">
                    <span className="text-xs font-medium text-[#172347]">
                      İnceleme kararı (UC-08 / IK-12)
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyTaskId === selectedTask.gorevId}
                        onClick={() => {
                          setAlert(null);
                          setRevisionTaskId(selectedTask.gorevId);
                          setRetGerekcesi("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-[7px] border border-amber-300 bg-[#FFF3DB] px-3.5 py-1.5 text-xs font-medium text-[#855000] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-amber-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <XCircle size={14} strokeWidth={1.5} />
                        Düzeltme iste
                      </button>
                      <button
                        type="button"
                        disabled={busyTaskId === selectedTask.gorevId}
                        onClick={() => handleReview(selectedTask.gorevId, true)}
                        className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#126348] px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-emerald-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCircle size={14} strokeWidth={1.5} />
                        {busyTaskId === selectedTask.gorevId ? "Onaylanıyor..." : "Onayla ve tamamla"}
                      </button>
                    </div>
                  </div>
                )}

                {selectedTask.durum === GorevDurumu.TAMAMLANDI && (
                  <p className="font-mono text-[11px] text-[#126348]">
                    Bu görev incelenip onaylanarak tamamlandı.
                  </p>
                )}
              </div>
            </div>

            {/* Sag (lg:col-span-4): Gorev Gecmisi Zaman Cizelgesi */}
            <div className="flex flex-col lg:col-span-4">
              <div className="mb-3 flex items-center justify-between border-b border-[#E0E7F2]/70 pb-3">
                <div className="flex items-center gap-1.5">
                  <History size={16} strokeWidth={1.5} className="text-[#354FDE]" />
                  <h3 className="text-[15px] font-semibold text-[#172347]">Görev geçmişi</h3>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#5B6B8C] tabular-nums">
                  {loadingHistory ? "Yükleniyor..." : `${displayedHistory.length} kayıt`}
                </span>
              </div>

              {loadingHistory && displayedHistory.length === 0 ? (
                <div className="rounded-[11px] border border-dashed border-[#E0E7F2] bg-[#F8FAFE] py-8 text-center text-xs text-[#5B6B8C]">
                  Hareket geçmişi getiriliyor...
                </div>
              ) : displayedHistory.length === 0 ? (
                <div className="rounded-[11px] border border-dashed border-[#E0E7F2] bg-[#F8FAFE] py-8 text-center text-xs text-[#5B6B8C]">
                  Bu görev için henüz durum geçişi kaydı bulunmuyor.
                </div>
              ) : (
                <ol className="relative max-h-[340px] space-y-3 overflow-y-auto pl-4 pr-1 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-[#E0E7F2]">
                  {displayedHistory.map((item) => (
                    <li key={item.gecmisId} className="relative">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[15px] top-1.5 h-2 w-2 rounded-full border border-white bg-[#354FDE]"
                      />
                      <div className="rounded-[11px] border border-[#E0E7F2]/80 bg-[#F8FAFE] p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-semibold text-[#172347]">
                            {item.oncekiDurum ? DURUM_LABELS[item.oncekiDurum] : "Oluşturuldu"} →{" "}
                            {DURUM_LABELS[item.yeniDurum]}
                          </span>
                        </div>
                        <p className="mt-1 leading-relaxed text-[#172347]/90">{item.yorum}</p>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#5B6B8C]">
                          <span className="inline-flex items-center gap-1">
                            <User size={11} strokeWidth={1.5} />
                            {item.islemYapan ? `${item.islemYapan.ad} ${item.islemYapan.soyad}` : "Sistem"}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Clock size={11} strokeWidth={1.5} />
                            {new Date(item.islemZamani).toLocaleString("tr-TR", {
                              timeZone: "Europe/Istanbul",
                            })}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Duzeltme Isteme Modali (IK-12 — AlertBanner dahil) */}
      {revisionTaskId !== null && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#172347]/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-[#E0E7F2] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="rounded border border-[#E0E7F2] bg-[#F5F7FC] px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#5B6B8C]">
                  IK-12
                </span>
                <h3 className="mt-2 text-[15px] font-semibold text-[#172347]">
                  Görev İçin Düzeltme İste
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#5B6B8C]">
                  Kural IK-12 gereği inceleme sorumlusu düzeltme isterken ret gerekçesi girmek zorundadır.
                </p>
              </div>
              <button
                type="button"
                disabled={busyTaskId === revisionTaskId}
                onClick={() => setRevisionTaskId(null)}
                className="rounded-lg p-1.5 text-[#5B6B8C] transition-colors hover:bg-[#F5F7FC] hover:text-[#172347] disabled:opacity-50"
                aria-label="Kapat"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            <div className="mt-3">
              <AlertBanner alert={alert} onClose={() => setAlert(null)} />
            </div>

            <textarea
              rows={3}
              value={retGerekcesi}
              onChange={(e) => setRetGerekcesi(e.target.value)}
              placeholder="Eksik veya hatalı kısımları açıklayınız..."
              className="mt-3 w-full rounded-[7px] border border-[#E0E7F2] bg-[#F8FAFE] p-3 text-xs text-[#172347] transition-colors focus:border-[#354FDE] focus:bg-white focus:outline-none"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyTaskId === revisionTaskId}
                onClick={() => setRevisionTaskId(null)}
                className="rounded-[7px] border border-[#E0E7F2] bg-white px-4 py-2 text-xs font-medium text-[#5B6B8C] transition-all duration-200 hover:bg-[#F5F7FC] active:scale-[0.98] disabled:opacity-50"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={busyTaskId === revisionTaskId}
                onClick={() => handleReview(revisionTaskId, false, retGerekcesi)}
                className="rounded-[7px] bg-amber-600 px-4 py-2 text-xs font-medium text-white transition-all duration-200 hover:bg-amber-700 active:scale-[0.98] disabled:opacity-50"
              >
                {busyTaskId === revisionTaskId ? "Gönderiliyor..." : "Düzeltmeye Gönder"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
