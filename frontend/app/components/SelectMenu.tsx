"use client";

import { Select } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectMenuProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  // read by screen readers, and shown as a tooltip
  label: string;
  className?: string;
  size?: "small" | "normal";
}

// radix does not allow "" as an item value, so an empty choice ("All templates") is stored as this
const EMPTY = "__empty__";

// a dropdown that looks the same on every browser and phone, with keyboard support from radix.
// use it in place of a native <select>.
export default function SelectMenu({ value, onChange, options, label, className = "", size = "normal" }: SelectMenuProps) {
  const height = size === "small" ? "h-7 text-[11px]" : "h-8 text-xs";

  return (
    <Select.Root value={value || EMPTY} onValueChange={(next) => onChange(next === EMPTY ? "" : next)}>
      <Select.Trigger
        aria-label={label}
        title={label}
        className={`${height} px-2.5 inline-flex items-center justify-between gap-2 min-w-0 bg-surface border border-theme rounded-md text-primary cursor-pointer hover:bg-surface-subtle focus:outline-none focus-visible:border-muted data-[state=open]:border-muted ${className}`}
      >
        <span className="truncate">
          <Select.Value />
        </span>
        <Select.Icon>
          <ChevronDown className="w-3.5 h-3.5 text-muted shrink-0" />
        </Select.Icon>
      </Select.Trigger>

      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={4}
          className="menu-pop z-[60] min-w-[var(--radix-select-trigger-width)] max-w-[min(20rem,calc(100vw-1rem))] max-h-[min(18rem,var(--radix-select-content-available-height))] overflow-hidden rounded-lg border border-theme bg-surface shadow-xl"
        >
          <Select.Viewport className="p-1">
            {options.map((option) => (
              <Select.Item
                key={option.value || EMPTY}
                value={option.value || EMPTY}
                className="relative h-7 pl-2 pr-7 flex items-center *:min-w-0 rounded text-xs text-primary cursor-pointer select-none outline-none data-[highlighted]:bg-surface-subtle"
              >
                <Select.ItemText>
                  <span className="block truncate">{option.label}</span>
                </Select.ItemText>
                <Select.ItemIndicator className="absolute right-2">
                  <Check className="w-3.5 h-3.5 text-terracotta" />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
