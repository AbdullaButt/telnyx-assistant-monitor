"use client";

import { formatDistanceToNow } from "date-fns";
import type { CallRow } from "@/lib/types";
import { CheckCircleIcon } from "./Icons";

export default function FlaggedList({
  rows,
  onSelect,
}: {
  rows: CallRow[];
  onSelect: (id: string) => void;
}) {
  const flagged = rows.filter((r) => r.signals.flagged);
  return (
    <div
      className="glass-card glass-hover fade-up flex h-full flex-col p-5"
      style={{ animationDelay: "300ms" }}
    >
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Flagged for attention</h2>
        <span className="text-xs tabular-nums text-[var(--text-dim)]">
          {flagged.length}
        </span>
      </div>
      <p className="mb-3 text-xs text-[var(--text-dim)]">
        negative sentiment · unresolved · breaches · high severity
      </p>
      {flagged.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-10 text-center">
          <p className="flex items-center justify-center gap-1.5 text-xs text-[var(--text-faint)]">
            Nothing flagged in this range.
            <CheckCircleIcon size={14} style={{ color: "#00c08b" }} />
          </p>
        </div>
      ) : (
        <ul className="scrollbar-thin max-h-[420px] space-y-2 overflow-y-auto pr-1">
          {flagged.map((r) => (
            <li key={r.id}>
              <button
                onClick={() => onSelect(r.id)}
                className="glass-inner w-full px-3.5 py-3 text-left transition hover:border-[#ef4444]/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold">
                    {r.from || "Unknown caller"}
                  </span>
                  <span className="shrink-0 text-[10px] text-[var(--text-faint)]">
                    {formatDistanceToNow(new Date(r.createdAt), {
                      addSuffix: true,
                    })}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {r.signals.flagReasons.map((reason) => (
                    <span
                      key={reason}
                      className="rounded-md bg-[#ef4444]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--err-text)]"
                    >
                      {reason}
                    </span>
                  ))}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
