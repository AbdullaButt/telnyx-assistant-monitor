"use client";

import { useCountUp } from "@/lib/useCountUp";
import { formatDuration } from "@/lib/ui";
import {
  ClockIcon,
  FlagIcon,
  PhoneIcon,
  StarIcon,
  TimerIcon,
  TrendingDownIcon,
} from "./Icons";

export interface MonitorStats {
  total: number;
  last24h: number;
  avgDurationMs: number | null;
  avgSatisfaction: number | null;
  negativePct: number | null;
  flagged: number;
}

function Card({
  label,
  sub,
  value,
  display,
  grad,
  icon,
  delay,
}: {
  label: string;
  sub: string;
  value: number;
  display?: string;
  grad: string;
  icon: React.ReactNode;
  delay: number;
}) {
  const n = useCountUp(value);
  return (
    <div
      className="glass-card glass-hover fade-up p-5"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-[var(--text-dim)]">{label}</p>
          <p
            className="mt-1 bg-clip-text text-3xl font-bold tabular-nums text-transparent"
            style={{ backgroundImage: grad }}
          >
            {display ?? n}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-faint)]">{sub}</p>
        </div>
        <span className="mt-0.5">{icon}</span>
      </div>
    </div>
  );
}

export default function StatCards({ stats }: { stats: MonitorStats }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
      <Card
        label="Total calls"
        sub="in selected range"
        value={stats.total}
        grad="var(--grad-calls)"
        icon={<PhoneIcon size={20} style={{ color: "#6366f1" }} />}
        delay={0}
      />
      <Card
        label="Last 24 hours"
        sub="recent activity"
        value={stats.last24h}
        grad="var(--grad-recent)"
        icon={<ClockIcon size={20} style={{ color: "#0ea5e9" }} />}
        delay={60}
      />
      <Card
        label="Avg duration"
        sub={
          stats.avgDurationMs === null
            ? "no duration data"
            : "approx, first\u2192last message"
        }
        value={
          stats.avgDurationMs === null
            ? 0
            : Math.round(stats.avgDurationMs / 1000)
        }
        display={
          stats.avgDurationMs === null
            ? "\u2014"
            : formatDuration(stats.avgDurationMs)
        }
        grad="var(--grad-duration)"
        icon={<TimerIcon size={20} style={{ color: "#10b981" }} />}
        delay={90}
      />
      <Card
        label="Avg satisfaction"
        sub={stats.avgSatisfaction === null ? "no score found" : "out of 5"}
        value={stats.avgSatisfaction ?? 0}
        display={
          stats.avgSatisfaction === null
            ? "—"
            : stats.avgSatisfaction.toFixed(1)
        }
        grad="var(--grad-satisfaction)"
        icon={<StarIcon filled size={20} style={{ color: "#f59e0b" }} />}
        delay={120}
      />
      <Card
        label="Negative sentiment"
        sub={
          stats.negativePct === null ? "no sentiment found" : "of scored calls"
        }
        value={stats.negativePct ?? 0}
        display={stats.negativePct === null ? "—" : `${stats.negativePct}%`}
        grad="var(--grad-negative)"
        icon={<TrendingDownIcon size={20} style={{ color: "#f97316" }} />}
        delay={180}
      />
      <Card
        label="Flagged"
        sub="needs attention"
        value={stats.flagged}
        grad="var(--grad-flagged)"
        icon={<FlagIcon size={20} style={{ color: "#ef4444" }} />}
        delay={240}
      />
    </div>
  );
}
