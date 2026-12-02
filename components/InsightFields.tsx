"use client";

import { flattenFields } from "@/lib/signals";
import {
  NEUTRAL_SIGNAL,
  chipBg,
  humanizeKey,
  sentimentColor,
  severityColor,
} from "@/lib/ui";
import type { ParsedInsight } from "@/lib/types";
import { LayersIcon } from "./Icons";

const PROSE_KEY = /evidence|quote|explanation|summary|reason/i;

function isProse(key: string, value: unknown): boolean {
  return (
    typeof value === "string" &&
    (value.trim().length > 60 || PROSE_KEY.test(key))
  );
}

function ValueBadge({ value }: { value: unknown }) {
  if (typeof value === "boolean") {
    return (
      <span
        className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
          value
            ? "bg-[#00c08b]/15 text-[var(--ok-text)]"
            : "bg-[#ef4444]/15 text-[var(--err-text)]"
        }`}
      >
        {value ? "yes" : "no"}
      </span>
    );
  }
  if (typeof value === "number") {
    return <span className="tabular-nums text-[var(--text)]">{value}</span>;
  }
  if (typeof value === "string") {
    const v = value.trim();
    const lower = v.toLowerCase();
    // Enum-ish: short single token → badge
    if (v.length <= 24 && !/\s/.test(v)) {
      const color =
        severityColor(lower) !== NEUTRAL_SIGNAL
          ? severityColor(lower)
          : sentimentColor(lower) !== NEUTRAL_SIGNAL
            ? sentimentColor(lower)
            : "#3b82f6";
      return (
        <span
          className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
          style={{ background: chipBg(color), color }}
        >
          {v}
        </span>
      );
    }
    return <span className="text-[var(--text)]">{v}</span>;
  }
  return (
    <span className="font-mono text-[11px] text-[var(--text-dim)]">
      {JSON.stringify(value)}
    </span>
  );
}

function InsightCard({ ins }: { ins: ParsedInsight }) {
  const fields =
    ins.parsed !== null && typeof ins.parsed === "object"
      ? flattenFields(ins.parsed)
      : null;
  return (
    <div className="glass-inner p-4">
      <h4 className="mb-2 text-xs font-semibold text-[var(--blue-text)]">
        {ins.name}
      </h4>
      {fields ? (
        <dl className="space-y-1.5">
          {fields.map(([k, v]) =>
            isProse(k, v) ? (
              <div key={k} className="text-xs">
                <dt className="text-[var(--text-dim)]">{humanizeKey(k)}</dt>
                <dd className="insight-quote mt-1 whitespace-pre-wrap border-l-2 border-[var(--line-strong)] pl-2.5 leading-relaxed text-[var(--text-dim)]">
                  {String(v)}
                </dd>
              </div>
            ) : (
              <div
                key={k}
                className="flex items-start justify-between gap-3 text-xs"
              >
                <dt className="shrink-0 text-[var(--text-dim)]">
                  {humanizeKey(k)}
                </dt>
                <dd className="text-right">
                  <ValueBadge value={v} />
                </dd>
              </div>
            )
          )}
        </dl>
      ) : (
        <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--text)]">
          {typeof ins.parsed === "string" ? ins.parsed : ins.raw}
        </p>
      )}
    </div>
  );
}

const OTHER_GROUP = "Other insights";

export default function InsightFields({
  insights,
}: {
  insights: ParsedInsight[];
}) {
  if (insights.length === 0) {
    return (
      <p className="text-xs text-[var(--text-faint)]">
        No insight results for this call yet.
      </p>
    );
  }

  // Group insights under their insight group; unknown group goes last.
  const byGroup = new Map<string, ParsedInsight[]>();
  for (const ins of insights) {
    const key = ins.groupName ?? "";
    const list = byGroup.get(key);
    if (list) list.push(ins);
    else byGroup.set(key, [ins]);
  }
  const sections = Array.from(byGroup.entries())
    .map(([name, list]) => ({ name: name || OTHER_GROUP, unknown: !name, list }))
    .sort((a, b) => Number(a.unknown) - Number(b.unknown));
  const onlyUnknown = sections.length === 1 && sections[0].unknown;

  return (
    <div className="space-y-4">
      {sections.map((sec) => (
        <section key={sec.name} className="insight-group-section">
          {!onlyUnknown && (
            <div className="mb-2 flex items-center gap-1.5">
              <LayersIcon size={12} className="text-[var(--text-faint)]" />
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-dim)]">
                {sec.name}
              </h4>
              <span className="rounded-full bg-[var(--chip-bg)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--text-faint)]">
                {sec.list.length}
              </span>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {sec.list.map((ins) => (
              <InsightCard key={ins.insightId} ins={ins} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
