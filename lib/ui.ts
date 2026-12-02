// Theme-aware signal palette: values are CSS variables defined (per theme)
// in app/globals.css, so chips and chart fills recolor in light mode.
export const NEUTRAL_SIGNAL = "var(--chip-neutral)";

export const SEVERITY_COLORS: Record<string, string> = {
  critical: "var(--sev-critical)",
  high: "var(--sev-high)",
  medium: "var(--sev-medium)",
  low: "var(--sev-low)",
  none: NEUTRAL_SIGNAL,
};

export const SENTIMENT_COLORS: Record<string, string> = {
  positive: "var(--sent-positive)",
  neutral: NEUTRAL_SIGNAL,
  negative: "var(--sent-negative)",
};

export function severityColor(sev: string): string {
  return SEVERITY_COLORS[sev] ?? NEUTRAL_SIGNAL;
}

export function sentimentColor(s: string): string {
  return SENTIMENT_COLORS[s] ?? NEUTRAL_SIGNAL;
}

/** Translucent chip background derived from any CSS color (incl. var()). */
export function chipBg(color: string): string {
  return `color-mix(in srgb, ${color} 15%, transparent)`;
}

export function assistantPortalUrl(assistantId: string): string {
  return `https://portal.telnyx.com/#/ai/assistants/${assistantId}`;
}

/** Format a millisecond duration as "4m 12s" / "38s" / "1h 04m". */
export function formatDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return "\u2014";
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

/** Humanize a snake_case / dotted field key for display. */
export function humanizeKey(key: string): string {
  return key
    .replace(/[_.]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
