"use client";

import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { tx } from "@/lib/telnyxClient";
import { chipBg, formatDuration, sentimentColor, severityColor } from "@/lib/ui";
import type { CallRow, TranscriptMessage } from "@/lib/types";
import InsightFields from "./InsightFields";
import { StarIcon } from "./Icons";

function SignalChips({ row }: { row: CallRow }) {
  const s = row.signals;
  const chips: Array<{ label: string; color: string; icon?: React.ReactNode }> =
    [];
  if (s.sentiment)
    chips.push({ label: s.sentiment, color: sentimentColor(s.sentiment) });
  if (s.satisfaction !== undefined)
    chips.push({
      label: `${s.satisfaction}`,
      color: "var(--warn-text)",
      icon: <StarIcon filled size={10} />,
    });
  if (s.resolved !== undefined)
    chips.push({
      label: s.resolved ? "resolved" : "unresolved",
      color: s.resolved ? "#00c08b" : "#ff9f45",
    });
  if (s.breach === true) chips.push({ label: "breach", color: "#ef4444" });
  if (s.severity && s.severity !== "none")
    chips.push({ label: s.severity, color: severityColor(s.severity) });
  if (chips.length === 0)
    return <span className="text-[11px] text-[var(--text-faint)]">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {chips.map((c) => (
        <span
          key={c.label}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
          style={{ background: chipBg(c.color), color: c.color }}
        >
          {c.icon}
          {c.label}
        </span>
      ))}
    </div>
  );
}

const TRANSCRIPT_PREVIEW = 150;

/**
 * Recording playback for one call leg. Fetched on expand (not upfront)
 * because the presigned mp3 URLs expire after ~10 minutes.
 */
function RecordingPlayer({ callLegId }: { callLegId: string }) {
  const [state, setState] = useState<
    { kind: "loading" } | { kind: "none" } | { kind: "ready"; url: string }
  >({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const qs = new URLSearchParams({ "filter[call_leg_id]": callLegId });
        const data = await tx(`recordings?${qs.toString()}`);
        const recs: any[] = data?.data ?? [];
        const rec = recs.find(
          (r) => r?.status === "completed" && r?.download_urls?.mp3
        );
        if (!cancelled) {
          setState(
            rec
              ? { kind: "ready", url: rec.download_urls.mp3 }
              : { kind: "none" }
          );
        }
      } catch {
        if (!cancelled) setState({ kind: "none" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [callLegId]);

  if (state.kind === "loading")
    return (
      <p className="text-[11px] text-[var(--text-faint)]">
        Looking for a recording…
      </p>
    );
  if (state.kind === "none")
    return (
      <p className="text-[11px] text-[var(--text-faint)]">
        No recording available for this call.
      </p>
    );
  return (
    <audio
      controls
      preload="none"
      src={state.url}
      className="h-9 w-full max-w-md"
    />
  );
}

function Transcript({ conversationId }: { conversationId: string }) {
  const [messages, setMessages] = useState<TranscriptMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const cache = useRef<Map<string, TranscriptMessage[]>>(new Map());

  useEffect(() => {
    let cancelled = false;
    const cached = cache.current.get(conversationId);
    if (cached) {
      setMessages(cached);
      return;
    }
    (async () => {
      try {
        const data = await tx(`ai/conversations/${conversationId}/messages`);
        const raw: any[] = data?.data ?? [];
        const msgs: TranscriptMessage[] = raw
          .map((m) => ({
            role: String(m.role ?? "unknown"),
            text:
              typeof m.text === "string"
                ? m.text
                : typeof m.content === "string"
                  ? m.content
                  : JSON.stringify(m.text ?? m.content ?? ""),
            created_at: m.created_at,
          }))
          .filter((m) => m.text && m.text !== '""');
        msgs.sort((a, b) =>
          (a.created_at ?? "") < (b.created_at ?? "") ? -1 : 1
        );
        if (!cancelled) {
          cache.current.set(conversationId, msgs);
          setMessages(msgs);
        }
      } catch (e: any) {
        if (!cancelled) setError(e?.message ?? "Failed to load transcript");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  if (error)
    return <p className="text-xs text-[var(--err-text)]">{error}</p>;
  if (!messages)
    return (
      <div className="flex items-center gap-2 text-xs text-[var(--text-dim)]">
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-[#3b82f6]" />
        Loading transcript…
      </div>
    );
  if (messages.length === 0)
    return (
      <p className="text-xs text-[var(--text-faint)]">No messages recorded.</p>
    );
  const truncated = !showAll && messages.length > TRANSCRIPT_PREVIEW;
  const visible = truncated ? messages.slice(-TRANSCRIPT_PREVIEW) : messages;
  return (
    <div className="scrollbar-thin max-h-80 space-y-2 overflow-y-auto pr-2">
      {truncated && (
        <button
          onClick={() => setShowAll(true)}
          className="w-full rounded-lg bg-[var(--chip-bg)] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-dim)] transition hover:bg-[var(--chip-bg-hover)] hover:text-[var(--text)]"
        >
          Showing last {TRANSCRIPT_PREVIEW} of {messages.length} messages · show
          all
        </button>
      )}
      {visible.map((m, i) => {
        const isAssistant = m.role === "assistant";
        return (
          <div
            key={i}
            className={`flex ${isAssistant ? "justify-start" : "justify-end"}`}
          >
            <div
              className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                isAssistant
                  ? "bg-[#3b82f6]/15 text-[var(--text)]"
                  : m.role === "user"
                    ? "bg-[#3b82f6]/12 text-[var(--text)]"
                    : "bg-[var(--chip-bg)] text-[var(--text-dim)]"
              }`}
            >
              <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wide text-[var(--text-faint)]">
                {m.role}
              </span>
              <span className="whitespace-pre-wrap">{m.text}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function CallsTable({
  rows,
  expandedId,
  onToggle,
}: {
  rows: CallRow[];
  expandedId: string | null;
  onToggle: (id: string | null) => void;
}) {
  return (
    <div
      className="glass-card fade-up p-5"
      style={{ animationDelay: "360ms" }}
    >
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Calls</h2>
        <span className="text-xs tabular-nums text-[var(--text-dim)]">
          {rows.length} in range
        </span>
      </div>
      <p className="mb-3 text-xs text-[var(--text-dim)]">
        click a row for insight details &amp; the transcript
      </p>
      {rows.length === 0 ? (
        <p className="py-10 text-center text-xs text-[var(--text-faint)]">
          No calls for this assistant in the selected range.
        </p>
      ) : (
        <div className="scrollbar-thin overflow-x-auto">
          <table className="calls-table w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--line)] text-[10px] uppercase tracking-wider text-[var(--text-faint)]">
                <th className="px-2 py-2">Time</th>
                <th className="px-2 py-2">Duration</th>
                <th className="px-2 py-2">From</th>
                <th className="px-2 py-2">To</th>
                <th className="px-2 py-2">Tools</th>
                <th className="px-2 py-2">Insights</th>
                <th className="px-2 py-2">Signals</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const expanded = expandedId === r.id;
                return (
                  <FragmentRow
                    key={r.id}
                    row={r}
                    expanded={expanded}
                    onToggle={() => onToggle(expanded ? null : r.id)}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function FragmentRow({
  row,
  expanded,
  onToggle,
}: {
  row: CallRow;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr
        onClick={onToggle}
        className={`cursor-pointer border-b border-[var(--line-soft)] transition hover:bg-[var(--row-hover)] ${
          expanded ? "row-expanded bg-[var(--row-hover)]" : ""
        }`}
      >
        <td className="sticky-col whitespace-nowrap px-2 py-2.5 tabular-nums text-[var(--text-dim)]">
          {format(new Date(row.createdAt), "d MMM HH:mm")}
        </td>
        <td
          className="whitespace-nowrap px-2 py-2.5 tabular-nums text-[var(--text-dim)]"
          title="approx — first to last message"
        >
          {formatDuration(row.durationMs)}
        </td>
        <td className="max-w-[140px] truncate px-2 py-2.5">{row.from || "—"}</td>
        <td className="max-w-[140px] truncate px-2 py-2.5">{row.to || "—"}</td>
        <td className="max-w-[160px] truncate px-2 py-2.5 text-[var(--text-dim)]">
          {row.calledTools.length > 0 ? row.calledTools.join(", ") : "—"}
        </td>
        <td className="px-2 py-2.5">
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
              row.insightStatus === "completed"
                ? "bg-[#00c08b]/15 text-[var(--ok-text)]"
                : row.insightStatus === "none"
                  ? "bg-[var(--chip-bg)] text-[var(--text-faint)]"
                  : "bg-[#f59e0b]/15 text-[var(--warn-text)]"
            }`}
          >
            {row.insightStatus}
          </span>
        </td>
        <td className="px-2 py-2.5">
          <SignalChips row={row} />
        </td>
      </tr>
      {expanded && (
        <tr className="border-b border-[var(--line-soft)]">
          <td colSpan={7} className="px-2 py-4">
            <div className="expanded-wrap">
            {row.callLegId && (
              <div className="mb-4">
                <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-faint)]">
                  Recording
                </h3>
                <RecordingPlayer callLegId={row.callLegId} />
              </div>
            )}
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              <div>
                <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-faint)]">
                  Insight results
                </h3>
                <InsightFields insights={row.insights} />
              </div>
              <div>
                <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-faint)]">
                  Transcript
                </h3>
                <Transcript conversationId={row.id} />
              </div>
            </div>
            <p className="mt-3 break-all font-mono text-[10px] text-[var(--text-faint)]">
              conversation {row.id}
            </p>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
