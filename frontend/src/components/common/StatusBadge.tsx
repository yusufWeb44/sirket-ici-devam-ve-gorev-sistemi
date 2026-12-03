"use client";
// Youssef AYOUBI - 230404906 (Devam, Izin, Gorev ve Talep Durum Etiketleri)
import React from "react";

interface BadgeStyle {
  pill: string;
  dot: string;
}

const GREEN_BADGE: BadgeStyle = {
  pill: "bg-[#E7F7EE] text-[#126348]",
  dot: "bg-[#126348]",
};

const RED_BADGE: BadgeStyle = {
  pill: "bg-[#FFEDF0] text-[#9B3041]",
  dot: "bg-[#9B3041]",
};

const PENDING_BADGE: BadgeStyle = {
  pill: "bg-[#FFF3DB] text-[#855000]",
  dot: "bg-[#855000]",
};

const LATE_BADGE: BadgeStyle = {
  pill: "border border-amber-200 bg-amber-50 text-amber-700",
  dot: "bg-amber-600",
};

const SEVERE_BADGE: BadgeStyle = {
  pill: "border border-orange-300 bg-orange-100 text-orange-800",
  dot: "bg-orange-600",
};

const ABSENT_BADGE: BadgeStyle = {
  pill: "border border-red-200 bg-red-100 text-red-800",
  dot: "bg-red-600",
};

const ACTIVE_INFO_BADGE: BadgeStyle = {
  pill: "bg-[#EEF2FF] text-[#2940C4]",
  dot: "bg-[#354FDE]",
};

const NEUTRAL_BADGE: BadgeStyle = {
  pill: "bg-[#F1F4FA] text-[#4C5C7B]",
  dot: "bg-[#6B7B9C]",
};

const STATUS_STYLES: Record<string, BadgeStyle> = {
  // İK-13: DevamDurumu ve Puanlar (GEC: amber, ASIRI_GEC: yüksek şiddetli turuncu uyarı, DEVAMSIZ: kırmızı)
  ERKEN: GREEN_BADGE,
  ERKEN_GIRIS: GREEN_BADGE,
  ZAMANINDA: GREEN_BADGE,
  NORMAL: GREEN_BADGE,
  YESIL_PUAN: GREEN_BADGE,
  GEC: LATE_BADGE,
  GEC_GIRIS: LATE_BADGE,
  KIRMIZI_PUAN: RED_BADGE,
  ASIRI_GEC: SEVERE_BADGE,
  DEVAMSIZ: ABSENT_BADGE,

  // IzinDurumu & TalepDurumu
  BEKLIYOR: PENDING_BADGE,
  BEKLEMEDE: PENDING_BADGE,
  ONAYLANDI: GREEN_BADGE,
  REDDEDILDI: RED_BADGE,
  IPTAL_EDILDI: NEUTRAL_BADGE,

  // GorevDurumu
  YENI: NEUTRAL_BADGE,
  ATANDI: ACTIVE_INFO_BADGE,
  DEVAM_EDIYOR: ACTIVE_INFO_BADGE,
  INCELEME_BEKLIYOR: PENDING_BADGE,
  DUZELTME_ISTENDI: PENDING_BADGE,
  TAMAMLANDI: GREEN_BADGE,

  // Oncelik
  DUSUK: NEUTRAL_BADGE,
  ORTA: PENDING_BADGE,
  YUKSEK: RED_BADGE,
  ACIL: RED_BADGE,
};

const LABELS: Record<string, string> = {
  ERKEN: "Erken",
  ERKEN_GIRIS: "Erken Giriş",
  ZAMANINDA: "Zamanında",
  NORMAL: "Normal",
  YESIL_PUAN: "Yeşil Puan",
  GEC: "Geç",
  GEC_GIRIS: "Geç Giriş",
  KIRMIZI_PUAN: "Kırmızı Puan",
  ASIRI_GEC: "Aşırı Geç",
  DEVAMSIZ: "Devamsız",
  BEKLIYOR: "Bekliyor",
  BEKLEMEDE: "Beklemede",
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
  const token = STATUS_STYLES[value] ?? NEUTRAL_BADGE;
  const label = LABELS[value] ?? value;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium ${token.pill}`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${token.dot}`} />
      <span>{label}</span>
    </span>
  );
}
