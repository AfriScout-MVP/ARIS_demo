/**
 * The ARIS mark: a heavy "A" whose crossbar is the referee's diagonal — bottom-left to top-right, the
 * diagonal system of control — ending in the ball. Drawn on a 512 grid; the tile cuts its top-right
 * corner on the same 45° line the diagonal runs along.
 */
export const MARK_A = "M206 90H306L442 430H354L256 185L158 430H70Z";
export const MARK_DIAGONAL = "M140 376L412 184";
export const MARK_BALL = { cx: 412, cy: 184, r: 46 };
export const MARK_TILE = "M0 0H368.6L512 143.4V512H0Z";
/** The ball's gold: bright enough to hold on the red tile and on dark ink. */
export const MARK_GOLD = "#fbbf24";

/** The glyph alone, in `currentColor` (the ball stays gold), framed to its own bounds. */
export function Mark({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="56 60 408 408" className={className} aria-hidden>
      <path d={MARK_A} fill="currentColor" />
      <path d={MARK_DIAGONAL} stroke="currentColor" strokeWidth="40" fill="none" />
      <circle {...MARK_BALL} fill={MARK_GOLD} />
    </svg>
  );
}

/** The ARIS emblem logo (`public/aris-logo.png`) with transparent background. */
export function MarkTile({ size = 40, className }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static export: images are unoptimised, a plain <img> is what Next would emit
    <img
      src="/aris-logo.png"
      width={size}
      height={size}
      alt=""
      aria-hidden
      className={`shrink-0 object-contain ${className ?? ""}`}
    />
  );
}
