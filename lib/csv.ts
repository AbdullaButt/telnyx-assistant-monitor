import { flattenFields } from "./signals";
import type { CallRow } from "./types";

function csvEscape(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * Build a CSV of the given call rows: call metadata plus the union of all
 * flattened insight fields (prefixed with the insight name).
 */
export function buildCsv(rows: CallRow[]): string {
  const metaCols = [
    "conversation_id",
    "created_at",
    "last_message_at",
    "duration_seconds",
    "from",
    "to",
    "channel",
    "called_tools",
    "insight_status",
    "sentiment",
    "satisfaction",
    "resolved",
    "flagged",
    "flag_reasons",
  ];

  // Collect flattened insight fields per row + the union of columns.
  const insightCols: string[] = [];
  const seen = new Set<string>();
  const perRow: Array<Record<string, string>> = rows.map((r) => {
    const fields: Record<string, string> = {};
    for (const ins of r.insights) {
      if (ins.parsed !== null && typeof ins.parsed === "object") {
        for (const [key, value] of flattenFields(ins.parsed)) {
          const col = `${ins.name}.${key}`;
          if (!seen.has(col)) {
            seen.add(col);
            insightCols.push(col);
          }
          fields[col] =
            value === null || value === undefined ? "" : String(value);
        }
      } else {
        const col = ins.name;
        if (!seen.has(col)) {
          seen.add(col);
          insightCols.push(col);
        }
        fields[col] = ins.raw;
      }
    }
    return fields;
  });

  const header = [...metaCols, ...insightCols];
  const lines = [header.map(csvEscape).join(",")];
  rows.forEach((r, i) => {
    const meta = [
      r.id,
      r.createdAt,
      r.lastMessageAt ?? "",
      r.durationMs === null ? "" : Math.round(r.durationMs / 1000),
      r.from,
      r.to,
      r.channel,
      r.calledTools.join("; "),
      r.insightStatus,
      r.signals.sentiment ?? "",
      r.signals.satisfaction ?? "",
      r.signals.resolved === undefined ? "" : String(r.signals.resolved),
      String(r.signals.flagged),
      r.signals.flagReasons.join("; "),
    ];
    const rest = insightCols.map((c) => perRow[i][c] ?? "");
    lines.push([...meta, ...rest].map(csvEscape).join(","));
  });
  return lines.join("\r\n");
}

/** Trigger a browser download of the CSV. */
export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
