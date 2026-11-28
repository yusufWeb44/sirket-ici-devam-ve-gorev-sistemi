"use client";
// Youssef AYOUBI - 230404906 (Devam, Izin, Gorev ve Talep Durum Etiketleri)
import React from "react";

const STATUS_STYLES: Record<string, string> = {
  // DevamDurumu (IK-13: Asiri Gec siyah gosterilir)
  ERKEN: "bg-emerald-100 text-emerald-800 border-emerald-200",
  ZAMANINDA: "bg-sky-100 text-sky-800 border-sky-200",
  GEC: "bg-rose-100 text-rose-800 border-rose-200",
  ASIRI_GEC: "bg-slate-900 text-white border-slate-900",
  DEVAMSIZ: "bg-red-100 text-red-900 border-red-300",

  // IzinDurumu & TalepDurumu
  BEKLIYOR: "bg-amber-100 text-amber-800 border-amber-200",
  ONAYLANDI: "bg-emerald-100 text-emerald-800 border-emerald-200",
  REDDEDILDI: "bg-rose-100 text-rose-800 border-rose-200",
  IPTAL_EDILDI: "bg-slate-100 text-slate-600 border-slate-200",

  // GorevDurumu
  YENI: "bg-slate-100 text-slate-700 border-slate-300",
  ATANDI: "bg-indigo-100 text-indigo-800 border-indigo-200",
  DEVAM_EDIYOR: "bg-blue-100 text-blue-800 border-blue-200",
  INCELEME_BEKLIYOR: "bg-amber-100 text-amber-800 border-amber-200",
  DUZELTME_ISTENDI: "bg-orange-100 text-orange-800 border-orange-200",
  TAMAMLANDI: "bg-emerald-100 text-emerald-800 border-emerald-200",

  // Oncelik
  DUSUK: "bg-slate-100 text-slate-700 border-slate-200",
  ORTA: "bg-sky-100 text-sky-800 border-sky-200",
  YUKSEK: "bg-orange-100 text-orange-800 border-orange-200",
  ACIL: "bg-rose-600 text-white border-rose-700",
};

const LABELS: Record<string, string> = {
  ERKEN: "Erken",
  ZAMANINDA: "Zamanında",
  GEC: "Geç",
  ASIRI_GEC: "Aşırı Geç",
  DEVAMSIZ: "Devamsız",
  BEKLIYOR: "Bekliyor",
  ONAYLANDI: "Onaylandı",
  REDDEDILDI: "Reddedildi",
  IPTAL_EDILDI: "İptal Edildi",
  YENI: "Yeni",
  ATANDI: "Atandı",
  DEVAM_EDIYOR: "Devam Ediyor",
  INCELEME_BEKLIYOR: "İnceleme Bekliyor",
  DUZELTME_ISTENDI: "Düzeltme İstendi",
  TAMAMLANDI: "Tamamlandı",
  DUSUK: "Düşük",
  ORTA: "Orta",
  YUKSEK: "Yüksek",
  ACIL: "Acil",
};

export function StatusBadge({ value }: { value: string }) {
  const style = STATUS_STYLES[value] ?? "bg-slate-100 text-slate-700 border-slate-200";
  const label = LABELS[value] ?? value;

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}>
      {label}
    </span>
  );
}
