"use client";

import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** ScoutIQ filter control rhythm: 40px on touch, 36px on pointer, green active ring. */
export const FILTER_CONTROL_BASE =
  "h-10 md:h-9 px-3 text-sm rounded-lg border transition-colors " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600/50";

export const FILTER_CHIP_ON =
  "border-green-600 bg-green-50 text-green-800 dark:border-green-500/60 dark:bg-green-500/10 dark:text-green-300";

export const FILTER_CHIP_OFF =
  "border-line bg-ink-2 text-chalk-dim hover:bg-ink-4 hover:text-chalk";

export interface FilterOption {
  value: string;
  label: string;
}

export function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
  disabled,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
  allLabel?: string;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  const list = allLabel ? [{ value: "", label: allLabel }, ...options] : options;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <label htmlFor={id} className="text-xs font-medium text-chalk-faint">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            FILTER_CONTROL_BASE,
            "w-full appearance-none border-field bg-ink-2 pr-9 text-chalk disabled:opacity-50",
          )}
        >
          {list.map((o) => (
            <option key={o.value} value={o.value} className="bg-ink-2">
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-chalk-faint"
        />
      </div>
    </div>
  );
}

export function FilterChipGroup({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
}) {
  return (
    <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 scrollbar-hide md:mx-0 md:flex-wrap md:px-0">
      <div role="group" aria-label={label} className="flex shrink-0 items-center gap-2 md:flex-wrap">
        {options.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={value === f.value}
            onClick={() => onChange(f.value)}
            className={cn(FILTER_CONTROL_BASE, "shrink-0 font-medium", value === f.value ? FILTER_CHIP_ON : FILTER_CHIP_OFF)}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}
