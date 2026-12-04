"use client";

import { useRef, useState } from "react";
import { CalendarDays, Clock } from "lucide-react";

function toLatinDigits(value: string) {
  return value
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

interface LatinNumberInputProps {
  value: number | string;
  onValueChange: (value: string) => void;
  className?: string;
  decimal?: boolean;
}

export function LatinNumberInput({ value, onValueChange, className, decimal }: LatinNumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      type="text"
      inputMode={decimal ? "decimal" : "numeric"}
      dir="ltr"
      value={draft ?? String(value)}
      onChange={(event) => {
        const next = toLatinDigits(event.target.value).replace(/[\u066B,]/g, ".").replace(/\u2212/g, "-");
        const validDraft = decimal ? /^-?\d*(?:\.\d*)?$/.test(next) : /^-?\d*$/.test(next);
        if (!validDraft) return;

        if (typeof value === "number") {
          setDraft(next);
          if (next !== "" && Number.isFinite(Number(next))) onValueChange(next);
        } else {
          onValueChange(next);
        }
      }}
      onBlur={() => setDraft(null)}
      className={className}
    />
  );
}

interface LatinDateTimeInputProps {
  type: "date" | "time";
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
  required?: boolean;
}

const datePattern = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const timePattern = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;

function isCalendarDate(value: string) {
  if (!datePattern.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function LatinDateTimeInput({ type, value, onValueChange, className, required }: LatinDateTimeInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const isDate = type === "date";
  const format = isDate ? datePattern : timePattern;
  const placeholder = isDate ? "YYYY-AA-GG" : "SS:DD";
  const pickerLabel = isDate ? "Takvimi aç" : "Saat seçiciyi aç";
  const PickerIcon = isDate ? CalendarDays : Clock;

  return (
    <div className="relative">
      <input
        type="text"
        dir="ltr"
        required={required}
        pattern={format.source}
        size={isDate ? 10 : 6}
        placeholder={placeholder}
        title={placeholder}
        value={draft ?? value}
        onChange={(event) => {
          const next = toLatinDigits(event.target.value);
          if (!(isDate ? /^[0-9-]*$/ : /^[0-9:]*$/).test(next)) return;

          const valid = next === "" || (isDate ? isCalendarDate(next) : timePattern.test(next));
          event.target.setCustomValidity(valid ? "" : `Geçerli bir ${isDate ? "tarih" : "saat"} girin (${placeholder}).`);
          setDraft(valid ? null : next);
          onValueChange(valid ? next : "");
        }}
        onBlur={(event) => {
          event.target.setCustomValidity("");
          setDraft(null);
        }}
        className={`${className ?? ""} pr-9`}
      />
      <input
        ref={picker}
        type={type}
        lang="en-US"
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-8 opacity-0"
        value={value}
        onChange={(event) => {
          setDraft(null);
          onValueChange(event.target.value);
        }}
      />
      <button
        type="button"
        aria-label={pickerLabel}
        className="absolute inset-y-0 right-0 flex w-8 items-center justify-center rounded-r-xl text-slate-600"
        onClick={() => {
          if (picker.current?.showPicker) {
            picker.current.showPicker();
          } else {
            picker.current?.focus();
          }
        }}
      >
        <PickerIcon className="h-4 w-4" />
      </button>
    </div>
  );
}
