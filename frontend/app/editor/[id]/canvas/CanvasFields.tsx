"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { roundMm } from "../../../utils/canvasGeometry";

// small shared inputs for the canvas editor panels

export const panelLabel = "text-[11px] font-medium text-muted";
export const panelInput =
  "w-full h-7 px-2 bg-surface border border-theme rounded-md text-xs text-primary outline-none focus:border-muted";

// a number field that always shows the value really used.
// above the maximum it snaps to the maximum right away, so "1000" never shows while 200 is used.
// below the minimum it waits, so typing 12 into a field with minimum 4 is not cut off at "1",
// and it settles on the minimum when the field is left. half typed values like "-" or "" are ignored.
export function NumberField({
  label,
  value,
  onChange,
  step = 0.5,
  min,
  max,
  title,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
  title?: string;
}) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : String(roundMm(value));
  const range = min !== undefined && max !== undefined ? `${min} to ${max}` : min !== undefined ? `at least ${min}` : max !== undefined ? `up to ${max}` : "";
  return (
    <label
      title={range ? `${title || label}: ${range}` : title}
      className="flex items-center h-7 min-w-0 border border-theme rounded-md bg-surface focus-within:border-muted overflow-hidden"
    >
      <span className="min-w-6 px-1 shrink-0 text-center text-[10px] text-muted">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        max={max}
        value={shown}
        onFocus={() => {
          setText(String(roundMm(value)));
          setFocused(true);
        }}
        onBlur={() => {
          // a value left below the minimum settles on the minimum
          const typed = parseFloat(text);
          if (Number.isFinite(typed) && min !== undefined && typed < min) onChange(min);
          setFocused(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onChange={(e) => {
          const next = parseFloat(e.target.value);
          if (!Number.isFinite(next)) {
            setText(e.target.value);
            return;
          }
          if (max !== undefined && next > max) {
            setText(String(max));
            onChange(max);
            return;
          }
          setText(e.target.value);
          if (min !== undefined && next < min) return;
          onChange(next);
        }}
        className="w-full min-w-0 h-full pr-1.5 bg-transparent text-xs text-primary tabular-nums outline-none"
      />
    </label>
  );
}

const HEX = /^#[0-9a-fA-F]{6}$/;

// a colour swatch with its hex code. allowNone adds a "none" choice, stored as "".
export function ColorField({
  value,
  onChange,
  allowNone = false,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  allowNone?: boolean;
  label: string;
}) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const isNone = value === "";
  const shown = focused ? text : isNone ? "" : value;

  return (
    <div className="min-w-0 flex items-center gap-1.5 h-7 px-1.5 border border-theme rounded-md bg-surface focus-within:border-muted">
      <input
        type="color"
        aria-label={label}
        title={label}
        value={isNone ? "#FFFFFF" : value}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        className={`w-5 h-5 shrink-0 rounded border-0 bg-transparent p-0 cursor-pointer ${isNone ? "opacity-30" : ""}`}
      />
      <input
        type="text"
        aria-label={`${label} hex code`}
        value={shown}
        placeholder={isNone ? "None" : "#000000"}
        maxLength={7}
        onFocus={() => {
          setText(isNone ? "" : value);
          setFocused(true);
        }}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const next = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
          setText(e.target.value);
          if (HEX.test(next)) onChange(next.toUpperCase());
        }}
        className="flex-1 min-w-0 bg-transparent text-xs text-primary tabular-nums uppercase outline-none placeholder:normal-case placeholder:text-muted"
      />
      {allowNone && (
        <button
          type="button"
          onClick={() => onChange(isNone ? "#2A3B5F" : "")}
          className="text-[10px] text-muted hover:text-primary cursor-pointer shrink-0"
          title={isNone ? "Add colour" : "Remove colour"}
        >
          {isNone ? "Add" : "None"}
        </button>
      )}
    </div>
  );
}

// a row of buttons where one is picked, e.g. left, centre, right
export function ChoiceButtons<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; icon?: LucideIcon }[];
}) {
  return (
    <div className="flex h-7 border border-theme rounded-md bg-surface overflow-hidden">
      {options.map((option) => {
        const Icon = option.icon;
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            title={option.label}
            aria-label={option.label}
            aria-pressed={active}
            className={`flex-1 inline-flex items-center justify-center text-[11px] font-medium cursor-pointer transition-colors border-r border-theme last:border-r-0 ${
              active ? "bg-surface-subtle text-primary" : "text-muted hover:text-primary"
            }`}
          >
            {Icon ? <Icon className="w-3.5 h-3.5" /> : option.label}
          </button>
        );
      })}
    </div>
  );
}

// an on or off button with an icon, e.g. italic
export function ToggleButton({
  active,
  onChange,
  icon: Icon,
  label,
}: {
  active: boolean;
  onChange: (active: boolean) => void;
  icon: LucideIcon;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!active)}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`w-7 h-7 shrink-0 inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer ${
        active ? "border-[#D98F56]/60 bg-[#D98F56]/15 text-[#D98F56]" :"border-theme bg-surface text-muted hover:text-primary"
      }`}
    >
      <Icon className="w-3.5 h-3.5" />
    </button>
  );
}

// a titled group in the properties panel
export function PanelGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-3 py-3 border-b border-theme space-y-2">
      <div className={panelLabel}>{title}</div>
      {children}
    </div>
  );
}
