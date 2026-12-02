import type {
  InsightRun,
  ParsedInsight,
  Sentiment,
  Signals,
} from "./types";

/**
 * Aggregate insight runs for a conversation: keep the most recent result per
 * insight_id across all runs, parsing JSON defensively.
 */
export function parseInsightRuns(
  runs: InsightRun[],
  insightNames: Map<string, string>,
  insightGroupNames?: Map<string, string>
): { status: string; insights: ParsedInsight[] } {
  let status = "none";
  const byInsight = new Map<
    string,
    { createdAt: string; insight: ParsedInsight }
  >();
  for (const run of runs ?? []) {
    if (run.status) status = run.status;
    for (const ci of run.conversation_insights ?? []) {
      if (!ci || typeof ci.insight_id !== "string") continue;
      const raw = typeof ci.result === "string" ? ci.result : JSON.stringify(ci.result);
      let parsed: unknown | null = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null; // plain-text result
      }
      const createdAt = run.created_at ?? "";
      const prev = byInsight.get(ci.insight_id);
      if (!prev || createdAt >= prev.createdAt) {
        byInsight.set(ci.insight_id, {
          createdAt,
          insight: {
            insightId: ci.insight_id,
            name: insightNames.get(ci.insight_id) ?? ci.insight_id,
            groupName: insightGroupNames?.get(ci.insight_id),
            parsed,
            raw,
          },
        });
      }
    }
  }
  const insights = Array.from(byInsight.values()).map((v) => v.insight);
  return { status: insights.length > 0 ? "completed" : status, insights };
}

/** Flatten a parsed insight value into [key, value] leaf pairs. */
export function flattenFields(
  value: unknown,
  prefix = ""
): Array<[string, unknown]> {
  if (value === null || value === undefined) return [];
  if (typeof value !== "object") {
    return [[prefix || "value", value]];
  }
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v !== "object" || v === null)) {
      return [[prefix || "value", value.join(", ")]];
    }
    return value.flatMap((v, i) =>
      flattenFields(v, prefix ? `${prefix}[${i}]` : `[${i}]`)
    );
  }
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) =>
    flattenFields(v, prefix ? `${prefix}.${k}` : k)
  );
}

function lastSegment(key: string): string {
  const parts = key.split(".");
  return parts[parts.length - 1].replace(/\[\d+\]$/, "").toLowerCase();
}

const SENTIMENTS: Sentiment[] = ["positive", "neutral", "negative"];

/**
 * Extract heuristic signals from all parsed insight results of one call.
 * Only reports a signal when a matching key actually exists.
 */
export function extractSignals(insights: ParsedInsight[]): Signals {
  const signals: Signals = { flagged: false, flagReasons: [] };

  for (const ins of insights) {
    if (ins.parsed === null || typeof ins.parsed !== "object") continue;
    for (const [key, value] of flattenFields(ins.parsed)) {
      const k = lastSegment(key);

      if (signals.sentiment === undefined && k.includes("sentiment")) {
        if (typeof value === "string") {
          const v = value.toLowerCase().trim();
          const match = SENTIMENTS.find((s) => v === s || v.includes(s));
          if (match) signals.sentiment = match;
        }
      }

      if (
        signals.satisfaction === undefined &&
        (k.includes("satisfaction") || k.includes("rating") || k === "score")
      ) {
        const num =
          typeof value === "number"
            ? value
            : typeof value === "string" && /^\d+(\.\d+)?$/.test(value.trim())
              ? parseFloat(value)
              : NaN;
        if (!Number.isNaN(num) && num >= 1 && num <= 5) {
          signals.satisfaction = num;
        }
      }

      if (signals.resolved === undefined && k.includes("resolved")) {
        if (typeof value === "boolean") signals.resolved = value;
        else if (value === "true" || value === "false") {
          signals.resolved = value === "true";
        }
      }

      if (signals.breach === undefined && k.includes("breach")) {
        if (typeof value === "boolean") signals.breach = value;
        else if (value === "true" || value === "false") {
          signals.breach = value === "true";
        }
      }

      if (signals.severity === undefined && k.includes("severity")) {
        if (typeof value === "string" && value.trim()) {
          signals.severity = value.toLowerCase().trim();
        }
      }
    }
  }

  if (signals.sentiment === "negative") {
    signals.flagReasons.push("Negative sentiment");
  }
  if (signals.resolved === false) {
    signals.flagReasons.push("Not resolved");
  }
  if (signals.breach === true) {
    signals.flagReasons.push("Breach detected");
  }
  if (signals.severity === "high" || signals.severity === "critical") {
    signals.flagReasons.push(`Severity: ${signals.severity}`);
  }
  signals.flagged = signals.flagReasons.length > 0;
  return signals;
}
