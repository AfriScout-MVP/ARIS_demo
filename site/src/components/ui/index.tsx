"use client";

import { useState } from "react";
import type { IconType } from "@/components/icons/glyphs";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ *
 * Tints — one set of colour tokens, shared by counters, cards and chips
 * so the same meaning is the same colour on every screen.
 * ------------------------------------------------------------------ */

export type Tint = "slate" | "pitch" | "amber" | "red" | "var" | "gold";

interface TintTokens {
  /** Card surface + border. */
  surface: string;
  /** A wash for a full-width panel, lighter than a counter tile. */
  wash: string;
  /** The number, or any text that carries the tint. */
  text: string;
  /** The label above the number. */
  label: string;
  /** Icon chip behind a Lucide glyph. */
  chip: string;
  /** Solid fill, for meters and rails. */
  fill: string;
}

export const tints: Record<Tint, TintTokens> = {
  slate: {
    surface: "border-line bg-ink-2",
    wash: "border-line bg-ink-2",
    text: "text-chalk",
    label: "text-chalk-dim",
    chip: "bg-green-600/10 text-green-700 dark:bg-green-500/15 dark:text-green-400",
    fill: "bg-chalk-faint",
  },
  pitch: {
    surface: "border-emerald-500/25 bg-emerald-500/10",
    wash: "border-emerald-500/20 bg-linear-to-b from-emerald-500/[0.07] to-ink-2",
    text: "text-pitch",
    label: "text-chalk-dim",
    chip: "bg-emerald-500/15 text-pitch",
    fill: "bg-pitch",
  },
  amber: {
    surface: "border-amber-500/25 bg-amber-500/10",
    wash: "border-amber-500/20 bg-linear-to-b from-amber-500/[0.07] to-ink-2",
    text: "text-amber",
    label: "text-chalk-dim",
    chip: "bg-amber-500/15 text-amber",
    fill: "bg-amber",
  },
  red: {
    surface: "border-rose-500/25 bg-rose-500/10",
    wash: "border-rose-500/20 bg-linear-to-b from-rose-500/[0.07] to-ink-2",
    text: "text-card-red",
    label: "text-chalk-dim",
    chip: "bg-rose-500/15 text-card-red",
    fill: "bg-card-red",
  },
  var: {
    surface: "border-blue-500/25 bg-blue-500/10",
    wash: "border-blue-500/20 bg-linear-to-b from-blue-500/[0.07] to-ink-2",
    text: "text-var",
    label: "text-chalk-dim",
    chip: "bg-blue-500/15 text-var",
    fill: "bg-var",
  },
  gold: {
    surface: "border-yellow-600/25 bg-yellow-600/10",
    wash: "border-yellow-600/20 bg-linear-to-b from-yellow-600/[0.07] to-ink-2",
    text: "text-gold-soft",
    label: "text-chalk-dim",
    chip: "bg-yellow-600/15 text-gold-soft",
    fill: "bg-gold-soft",
  },
};

/* ------------------------------------------------------------------ *
 * Surfaces
 * ------------------------------------------------------------------ */

export function Card({
  children,
  className,
  interactive = false,
  padded = true,
  tint,
}: {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
  padded?: boolean;
  /** Washes the panel in one meaning's colour. Use on the panel a page is about. */
  tint?: Tint;
}) {
  return (
    <section
      className={cn(
        "panel rounded-[14px] border",
        tint ? tints[tint].wash : "border-line bg-ink-2",
        padded && "p-4 sm:p-6",
        interactive && "lift",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  icon: Icon,
  tint = "slate",
  className,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  icon?: IconType;
  tint?: Tint;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-2", className)}>
      <div className="flex min-w-0 flex-1 basis-40 items-start gap-2.5">
        {Icon && (
          <span
            className={cn(
              "mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px]",
              tints[tint].chip,
            )}
          >
            <Icon size={16} />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-chalk">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm leading-snug text-chalk-dim">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="max-w-full shrink-0 [&>span]:whitespace-normal">{action}</div>}
    </div>
  );
}

/** A pitch marking used as a section rule. */
export function ChalkRule({ className }: { className?: string }) {
  return <div className={cn("chalk-rule", className)} />;
}

/* ------------------------------------------------------------------ *
 * Badges — colour only where the Laws assign meaning
 * ------------------------------------------------------------------ */

export type Tone = "neutral" | "pitch" | "amber" | "red" | "var" | "gold" | "chalk";

const toneClass: Record<Tone, string> = {
  neutral: "border-line bg-wash/[0.04] text-chalk-dim",
  pitch: "border-emerald-500/30 bg-emerald-500/[0.08] text-pitch",
  amber: "border-amber-500/30 bg-amber-500/[0.08] text-amber",
  red: "border-rose-500/30 bg-rose-500/[0.08] text-card-red",
  var: "border-blue-500/30 bg-blue-500/[0.08] text-var",
  gold: "border-yellow-600/30 bg-yellow-600/[0.08] text-gold-soft",
  chalk: "border-pitch bg-pitch text-on-pitch",
};

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-[5px] border px-2 py-0.5 text-xs font-semibold",
        toneClass[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Dot({ tone = "neutral", pulse = false }: { tone?: Tone; pulse?: boolean }) {
  const fill: Record<Tone, string> = {
    neutral: "bg-chalk-faint",
    pitch: "bg-pitch",
    amber: "bg-amber",
    red: "bg-card-red",
    var: "bg-var",
    gold: "bg-gold-soft",
    chalk: "bg-chalk",
  };
  return <span className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-full", fill[tone], pulse && "live-dot")} />;
}

/* ------------------------------------------------------------------ *
 * Controls
 * ------------------------------------------------------------------ */

/** The one "selected / primary" fill, shared by buttons, tabs and filter chips. */
export const PRIMARY_FILL = "bg-green-700 text-white dark:bg-green-600";

/** A filter chip or pill toggle; `active` wears the primary fill. */
export function chipClass({ active, pill = true, className }: { active: boolean; pill?: boolean; className?: string }) {
  return cn(
    "inline-flex min-h-9 items-center gap-1.5 border px-3 text-sm font-medium transition-colors max-sm:min-h-10",
    pill ? "rounded-full" : "rounded-lg",
    active ? cn("border-transparent", PRIMARY_FILL) : "border-field bg-ink-2 text-chalk-dim hover:border-line-strong hover:text-chalk",
    className,
  );
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
};

/** The button's look as a class string, so a link (`<Link>`) can wear it too. */
export function buttonClass({ variant = "secondary", size = "md", className }: Pick<ButtonProps, "variant" | "size" | "className"> = {}) {
  return cn(
    "inline-flex items-center justify-center gap-1.5 font-medium transition-all disabled:cursor-not-allowed disabled:opacity-40",
    size === "sm" ? "min-h-10 rounded-md px-3 py-1.5 text-xs sm:min-h-0" : "min-h-10 rounded-lg px-4 py-2.5 text-sm",
    // ScoutIQ primary green accent: #15803d / #16a34a in light, #16a34a in dark.
    variant === "primary" && "bg-green-700 text-white shadow-[0_6px_14px_-8px_rgba(21,128,61,0.75)] hover:bg-green-800 dark:bg-green-600 dark:hover:bg-green-500",
    variant === "secondary" && "border border-field bg-ink-2 text-chalk-dim hover:bg-ink-3 hover:text-chalk",
    variant === "ghost" && "text-chalk-dim hover:bg-green-600/10 hover:text-chalk",
    variant === "danger" && "border border-red-500/30 bg-red-500/10 text-card-red hover:bg-red-500/20",
    className,
  );
}

export function Button({ variant = "secondary", size = "md", className, ...props }: ButtonProps) {
  return <button {...props} className={buttonClass({ variant, size, className })} />;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("scroll-x inline-flex max-w-full rounded-lg border border-field bg-ink-2 p-0.5", className)} role="tablist">
      {options.map((option) => (
        <button
          key={option.value}
          role="tab"
          aria-selected={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "min-h-9 shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
            value === option.value ? PRIMARY_FILL : "text-chalk-faint hover:text-chalk",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label?: string;
  value: string;
  onChange: (next: string) => void;
  options: { value: string; label: string }[];
  className?: string;
}) {
  return (
    <label className={cn("flex flex-col gap-1", className)}>
      {label && <span className="text-xs font-semibold text-chalk-dim">{label}</span>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full appearance-none rounded-lg border border-field bg-ink-2 px-3 py-2 text-sm text-chalk outline-none hover:border-green-600/50 focus:border-green-600 focus:ring-2 focus:ring-green-600/40"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-ink-2">
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/* ------------------------------------------------------------------ *
 * Data display
 * ------------------------------------------------------------------ */

/** `chalk` is kept as the neutral name so older call sites still read right. */
export type BoardTone = "chalk" | Tint;

/**
 * The added-time board — a counter tile. The tint carries the meaning
 * (green confirmed, amber pending, red unfilled, sky under review, gold
 * catalogue), so a row of these can be read by colour before it is read.
 */
export function Board({
  label,
  value,
  unit,
  delta,
  hint,
  icon: Icon,
  primary = false,
  tone = "chalk",
  className,
}: {
  label: string;
  value: string | number;
  unit?: string;
  delta?: number;
  hint?: string;
  icon?: IconType;
  primary?: boolean;
  tone?: BoardTone;
  className?: string;
}) {
  const tint = tints[tone === "chalk" ? "slate" : tone];

  return (
    <div
      className={cn(
        "panel relative overflow-hidden rounded-[14px] border p-4",
        tint.surface,
        primary && tone === "chalk" && "border-line-strong bg-ink-3",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={cn("hyphens-auto break-words text-xs font-semibold leading-tight first-letter:uppercase", tint.label)}>{label}</p>
        {Icon && (
          <span
            className={cn(
              "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
              tint.chip,
            )}
          >
            <Icon size={13} />
          </span>
        )}
      </div>
      <p className="mt-2 flex items-baseline gap-1.5">
        <span
          className={cn(
            "board",
            primary ? "text-4xl leading-none" : "text-2xl leading-none",
            tint.text,
          )}
        >
          {value}
        </span>
        {unit && <span className="text-xs text-chalk-dim">{unit}</span>}
      </p>
      {delta !== undefined && (
        <p className={cn("mt-1.5 text-xs font-semibold tnum", delta >= 0 ? "text-pitch" : "text-card-red")}>
          {delta >= 0 ? "+" : "−"}
          {Math.abs(delta).toFixed(1)}
        </p>
      )}
      {hint && <p className="mt-1.5 text-xs leading-snug text-chalk-dim">{hint}</p>}
    </div>
  );
}

export function Meter({
  value,
  max = 100,
  tone = "chalk",
  className,
}: {
  value: number;
  max?: number;
  tone?: BoardTone;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const fill = tone === "chalk" ? "bg-chalk" : tints[tone].fill;
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-wash/[0.08]", className)}>
      <div className={cn("h-full rounded-full transition-[width] duration-500", fill)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function ScoreRing({
  value,
  size = 60,
  label,
  className,
}: {
  value: number;
  size?: number;
  label?: string;
  className?: string;
}) {
  const stroke = size >= 80 ? 5 : 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;
  const colour = value >= 88 ? "var(--pitch)" : value >= 78 ? "var(--amber)" : "var(--card-red)";

  return (
    <div
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" style={{ stroke: "var(--line)" }} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          style={{ stroke: colour }}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute flex flex-col items-center leading-none">
        <span className="board text-chalk" style={{ fontSize: size * 0.27 }}>
          {value.toFixed(0)}
        </span>
        {label && <span className="mt-0.5 text-[10px] text-chalk-faint">{label}</span>}
      </span>
    </div>
  );
}

export function Avatar({
  initials,
  photoUrl,
  name,
  size = 32,
  tone = "neutral",
  className,
}: {
  initials: string;
  /** The official's photo; initials are drawn when there is none or it fails to load. */
  photoUrl?: string | null;
  /** Accessible name of the photo. */
  name?: string;
  size?: number;
  tone?: "neutral" | "chalk";
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const shape = "inline-flex shrink-0 items-center justify-center rounded-[32%]";

  if (photoUrl && failed !== photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- static export: next/image would only add a loader
      <img
        src={photoUrl}
        alt={name ?? initials}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(photoUrl)}
        className={cn(shape, "border border-line bg-ink-3 object-cover", className)}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      className={cn(
        shape,
        "font-semibold",
        tone === "chalk"
          ? PRIMARY_FILL
          : "border border-line bg-ink-3 text-chalk-dim",
        className,
      )}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials}
    </span>
  );
}

export function EmptyState({
  title,
  hint,
  action,
  className,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-2 rounded-[14px] border border-dashed border-line-strong px-6 py-10 text-center", className)}>
      <p className="text-sm font-medium text-chalk-dim">{title}</p>
      {hint && <p className="max-w-sm text-sm text-chalk-faint">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Column label for dense tables. */
export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={cn(
        "whitespace-nowrap px-4 py-3 text-left text-xs font-semibold text-chalk-dim",
        className,
      )}
    >
      {children}
    </th>
  );
}

export function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={cn("whitespace-nowrap px-4 py-3 text-sm text-chalk dark:text-chalk-dim", className)}>{children}</td>;
}
