"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { flattenFields } from "@/lib/signals";
import { humanizeKey } from "@/lib/ui";
import type { CallRow } from "@/lib/types";

const TOOLTIP_STYLE = {
  background: "var(--tooltip-bg)",
  border: "1px solid var(--tooltip-border)",
  borderRadius: 12,
  fontSize: 12,
  backdropFilter: "blur(8px)",
} as const;

const TOOLTIP_ITEM = { color: "var(--tooltip-text)" } as const;
const TOOLTIP_LABEL = { color: "var(--tooltip-label)" } as const;
const AXIS_TICK = { fill: "var(--chart-tick)", fontSize: 11 } as const;
const AXIS_LINE = { stroke: "var(--chart-axis)" } as const;

const MAX_DISTINCT = 8;
const MAX_VALUE_LEN = 50; // longer strings are treated as free text, not enums

/**
 * Enum-like insight fields across the current rows: string-valued fields with
 * at most MAX_DISTINCT short distinct values (e.g. call_reason, category,
 * severity), with per-value counts.
 */
function enumFields(rows: CallRow[]): Map<string, Map<string, number>> {
  const fields = new Map<string, Map<string, number>>();
  const disqualified = new Set<string>();
  for (const r of rows) {
    for (const ins of r.insights) {
      if (ins.parsed === null || typeof ins.parsed !== "object") continue;
      for (const [key, value] of flattenFields(ins.parsed)) {
        const field = `${ins.name} · ${key}`;
        if (disqualified.has(field)) continue;
        if (typeof value !== "string") {
          if (typeof value === "boolean") {
            // booleans are enum-like too
          } else {
            continue;
          }
        }
        const v = String(value).trim();
        if (!v || v.length > MAX_VALUE_LEN) {
          disqualified.add(field);
          fields.delete(field);
          continue;
        }
        let counts = fields.get(field);
        if (!counts) {
          counts = new Map();
          fields.set(field, counts);
        }
        counts.set(v, (counts.get(v) ?? 0) + 1);
        if (counts.size > MAX_DISTINCT) {
          disqualified.add(field);
          fields.delete(field);
        }
      }
    }
  }
  return fields;
}

export default function Breakdown({ rows }: { rows: CallRow[] }) {
  const fields = useMemo(() => enumFields(rows), [rows]);
  const fieldNames = useMemo(() => Array.from(fields.keys()).sort(), [fields]);
  const [selected, setSelected] = useState<string>("");

  // Keep the selection valid as rows change.
  useEffect(() => {
    if (fieldNames.length === 0) return;
    if (!selected || !fields.has(selected)) setSelected(fieldNames[0]);
  }, [fieldNames, fields, selected]);

  if (fieldNames.length === 0) return null;

  const counts = fields.get(selected);
  const data = counts
    ? Array.from(counts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count)
    : [];

  return (
    <div className="glass-card glass-hover fade-up mt-6 p-5" style={{ animationDelay: "300ms" }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Insight breakdown</h2>
          <p className="text-xs text-[var(--text-dim)]">
            calls per value for a categorical insight field
          </p>
        </div>
        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          className="glass-inner max-w-full rounded-xl bg-[var(--input-bg)] px-3 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[#00c08b]/50"
        >
          {fieldNames.map((f) => (
            <option key={f} value={f}>
              {humanizeKey(f.split(" · ").pop() ?? f)} — {f.split(" · ")[0]}
            </option>
          ))}
        </select>
      </div>
      <div className="mt-3 h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
            <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="value"
              tick={AXIS_TICK}
              axisLine={AXIS_LINE}
              tickLine={false}
              interval={0}
              tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 13)}…` : v)}
            />
            <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={AXIS_LINE} tickLine={false} />
            <Tooltip
              cursor={{ fill: "var(--chart-cursor)" }}
              contentStyle={TOOLTIP_STYLE}
              itemStyle={TOOLTIP_ITEM}
              labelStyle={TOOLTIP_LABEL}
            />
            <Bar dataKey="count" name="Calls" fill="#00c08b" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
