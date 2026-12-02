"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { eachDayOfInterval, format, startOfDay, subDays } from "date-fns";
import type { CallRow } from "@/lib/types";
import { SENTIMENT_COLORS } from "@/lib/ui";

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

function dayBuckets(rows: CallRow[], days: number) {
  const today = startOfDay(new Date());
  const interval = eachDayOfInterval({
    start: subDays(today, days - 1),
    end: today,
  });
  const buckets = new Map<
    string,
    {
      label: string;
      calls: number;
      positive: number;
      neutral: number;
      negative: number;
      satSum: number;
      satCount: number;
    }
  >();
  for (const d of interval) {
    buckets.set(format(d, "yyyy-MM-dd"), {
      label: format(d, "d MMM"),
      calls: 0,
      positive: 0,
      neutral: 0,
      negative: 0,
      satSum: 0,
      satCount: 0,
    });
  }
  for (const r of rows) {
    const key = format(startOfDay(new Date(r.createdAt)), "yyyy-MM-dd");
    const b = buckets.get(key);
    if (!b) continue;
    b.calls++;
    if (r.signals.sentiment) b[r.signals.sentiment]++;
    if (r.signals.satisfaction !== undefined) {
      b.satSum += r.signals.satisfaction;
      b.satCount++;
    }
  }
  return Array.from(buckets.values());
}

export default function Charts({
  rows,
  days,
}: {
  rows: CallRow[];
  days: number;
}) {
  const data = useMemo(() => dayBuckets(rows, days), [rows, days]);
  const hasSentiment = rows.some((r) => r.signals.sentiment !== undefined);
  const hasSatisfaction = rows.some(
    (r) => r.signals.satisfaction !== undefined
  );
  const satData = useMemo(
    () =>
      data.map((d) => ({
        label: d.label,
        avg: d.satCount > 0 ? +(d.satSum / d.satCount).toFixed(2) : null,
      })),
    [data]
  );

  const chartCount = 1 + (hasSentiment ? 1 : 0) + (hasSatisfaction ? 1 : 0);

  return (
    <div
      className={`grid grid-cols-1 gap-6 ${
        chartCount >= 3
          ? "xl:grid-cols-3"
          : chartCount === 2
            ? "lg:grid-cols-2"
            : ""
      }`}
    >
      <div className="glass-card glass-hover fade-up p-5" style={{ animationDelay: "120ms" }}>
        <h2 className="text-sm font-semibold">Call volume</h2>
        <p className="mb-3 text-xs text-[var(--text-dim)]">calls per day</p>
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={AXIS_TICK} axisLine={AXIS_LINE} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
              <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={AXIS_LINE} tickLine={false} />
              <Tooltip cursor={{ fill: "var(--chart-cursor)" }} contentStyle={TOOLTIP_STYLE} itemStyle={TOOLTIP_ITEM} labelStyle={TOOLTIP_LABEL} />
              <Bar dataKey="calls" name="Calls" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {hasSentiment && (
        <div className="glass-card glass-hover fade-up p-5" style={{ animationDelay: "180ms" }}>
          <h2 className="text-sm font-semibold">Sentiment over time</h2>
          <p className="mb-3 text-xs text-[var(--text-dim)]">calls with a sentiment signal</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={AXIS_TICK} axisLine={AXIS_LINE} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={AXIS_LINE} tickLine={false} />
                <Tooltip cursor={{ fill: "var(--chart-cursor)" }} contentStyle={TOOLTIP_STYLE} itemStyle={TOOLTIP_ITEM} labelStyle={TOOLTIP_LABEL} />
                <Bar dataKey="positive" name="Positive" stackId="s" fill={SENTIMENT_COLORS.positive} />
                <Bar dataKey="neutral" name="Neutral" stackId="s" fill="var(--sent-neutral-bar)" />
                <Bar dataKey="negative" name="Negative" stackId="s" fill={SENTIMENT_COLORS.negative} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {hasSatisfaction && (
        <div className="glass-card glass-hover fade-up p-5" style={{ animationDelay: "240ms" }}>
          <h2 className="text-sm font-semibold">Satisfaction trend</h2>
          <p className="mb-3 text-xs text-[var(--text-dim)]">daily average score (1–5)</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={satData} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={AXIS_TICK} axisLine={AXIS_LINE} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                <YAxis domain={[0, 5]} tick={AXIS_TICK} axisLine={AXIS_LINE} tickLine={false} />
                <Tooltip cursor={{ stroke: "var(--tooltip-border)" }} contentStyle={TOOLTIP_STYLE} itemStyle={TOOLTIP_ITEM} labelStyle={TOOLTIP_LABEL} />
                <Line type="monotone" dataKey="avg" name="Avg satisfaction" stroke="#00c08b" strokeWidth={2} connectNulls dot={{ r: 3, fill: "#00c08b" }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
