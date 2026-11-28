"use client";
// Ahmad Alamin - 230404933 (IK Kurali Red/Basari Uyari Bileseni)
import React from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { AlertState } from "@/types/domain";

interface AlertBannerProps {
  alert: AlertState | null;
  onClose?: () => void;
}

export function AlertBanner({ alert, onClose }: AlertBannerProps) {
  if (!alert) return null;

  const isError = alert.type === "error";

  return (
    <div
      role="alert"
      className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-sm ${
        isError
          ? "border-rose-300 bg-rose-50 text-rose-900"
          : "border-emerald-300 bg-emerald-50 text-emerald-900"
      }`}
    >
      <div className="flex items-start gap-2.5">
        {isError ? (
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        )}
        <div>
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            <span>{isError ? "İşlem Reddedildi" : "İşlem Başarılı"}</span>
            {alert.rule && (
              <span
                className={`rounded px-2 py-0.5 text-xs font-bold tracking-wide ${
                  isError ? "bg-rose-200 text-rose-900" : "bg-emerald-200 text-emerald-900"
                }`}
              >
                {alert.rule}
              </span>
            )}
          </div>
          <p className="mt-0.5 leading-relaxed">{alert.message}</p>
        </div>
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
          aria-label="Kapat"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
