"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { subDays, subHours } from "date-fns";
import { mapWithConcurrency, tx } from "@/lib/telnyxClient";
import { extractSignals, parseInsightRuns } from "@/lib/signals";
import { assistantPortalUrl } from "@/lib/ui";
import type {
  CallRow,
  Conversation,
  InsightGroup,
  InsightRun,
  Selection,
} from "@/lib/types";
import { buildCsv, downloadCsv } from "@/lib/csv";
import AuroraBackdrop from "./AuroraBackdrop";
import StatCards from "./StatCards";
import { SignalIcon } from "./Icons";
import Charts from "./Charts";
import Breakdown from "./Breakdown";
import FlaggedList from "./FlaggedList";
import CallsTable from "./CallsTable";
import ThemeToggle from "./ThemeToggle";

type Range = "24h" | "7d" | "30d" | "all";

const RANGES: Array<{ key: Range; label: string }> = [
  { key: "24h", label: "24h" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "all", label: "All" },
];

// The Telnyx API caps each page at 100 rows; page until the range is covered
// or this many conversations have been fetched.
const PAGE_SIZE = 100;
const MAX_CONVERSATIONS = 500;

function rangeCutoff(range: Range): Date | null {
  if (range === "24h") return subHours(new Date(), 24);
  if (range === "7d") return subDays(new Date(), 7);
  if (range === "30d") return subDays(new Date(), 30);
  return null;
}

function parseCalledTools(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v));
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map((v) => String(v));
      return [String(parsed)];
    } catch {
      return value.split(",").map((s) => s.trim()).filter(Boolean);
    }
  }
  return [];
}

export default function Dashboard({
  selection,
  onChangeAssistant,
  onLogout,
}: {
  selection: Selection;
  onChangeAssistant: () => void;
  onLogout: () => void;
}) {
  const [rows, setRows] = useState<CallRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [range, setRange] = useState<Range>("7d");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const inFlight = useRef(false);
  // Cache of completed insight runs per conversation id.
  const insightCache = useRef<Map<string, InsightRun[]>>(new Map());
  const insightNames = useRef<Map<string, string>>(new Map());
  // insight id -> name of the insight group it belongs to.
  const insightGroupNames = useRef<Map<string, string>>(new Map());
  const namesLoaded = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setRefreshing(true);
    try {
      // 1. Resolve insight id -> name from the selected groups (once).
      if (!namesLoaded.current) {
        const g = await tx("ai/conversations/insight-groups");
        const groups: InsightGroup[] = g?.data ?? [];
        const selected = new Set(selection.groupIds);
        for (const grp of groups) {
          if (!selected.has(grp.id)) continue;
          for (const ins of grp.insights ?? []) {
            insightNames.current.set(ins.id, ins.name);
            insightGroupNames.current.set(ins.id, grp.name);
          }
        }
        namesLoaded.current = true;
      }

      // 2. Conversations for this assistant: server-side filter + date range,
      //    paginated 100 at a time (the API caps each page at 100 rows).
      const params = new URLSearchParams();
      params.set("metadata->assistant_id", `eq.${selection.assistantId}`);
      params.set("order", "created_at.desc");
      params.set("limit", String(PAGE_SIZE));
      const cutoff = rangeCutoff(range);
      if (cutoff) params.set("created_at", `gte.${cutoff.toISOString()}`);
      const conversations: Conversation[] = [];
      for (let offset = 0; offset < MAX_CONVERSATIONS; offset += PAGE_SIZE) {
        params.set("offset", String(offset));
        const page = await tx(`ai/conversations?${params.toString()}`);
        const pageData: Conversation[] = page?.data ?? [];
        conversations.push(...pageData);
        if (pageData.length < PAGE_SIZE) break;
      }

      // 3. Insight runs per conversation, concurrency-limited & cached.
      const runsPerConv = await mapWithConcurrency(
        conversations,
        5,
        async (c) => {
          const cached = insightCache.current.get(c.id);
          if (cached) return cached;
          let runs: InsightRun[] = [];
          try {
            const data = await tx(
              `ai/conversations/${c.id}/conversations-insights`
            );
            runs = data?.data ?? [];
          } catch {
            runs = [];
          }
          // Only cache once at least one run has finished, so pending
          // insight jobs are re-checked on the next refresh.
          if (runs.some((r) => r.status === "completed")) {
            insightCache.current.set(c.id, runs);
          }
          return runs;
        }
      );

      const nextRows: CallRow[] = conversations.map((c, i) => {
        const meta = c.metadata ?? {};
        const { status, insights } = parseInsightRuns(
          runsPerConv[i],
          insightNames.current,
          insightGroupNames.current
        );
        const durationMs = c.last_message_at
          ? Math.max(
              0,
              new Date(c.last_message_at).getTime() -
                new Date(c.created_at).getTime()
            )
          : null;
        return {
          id: c.id,
          createdAt: c.created_at,
          lastMessageAt: c.last_message_at ?? null,
          durationMs,
          callLegId:
            typeof meta.call_leg_id === "string" && meta.call_leg_id
              ? meta.call_leg_id
              : null,
          from: String(meta.from ?? meta.telnyx_end_user_target ?? ""),
          to: String(meta.to ?? meta.telnyx_agent_target ?? ""),
          channel: String(meta.telnyx_conversation_channel ?? ""),
          calledTools: parseCalledTools(meta.called_tools),
          insightStatus: status,
          insights,
          signals: extractSignals(insights),
        };
      });
      nextRows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      setRows(nextRows);
      setError(null);
      setLastUpdated(new Date());
    } catch (e: any) {
      setError(e?.message ?? "Failed to load dashboard data");
      if (e?.status === 401) onLogout();
    } finally {
      setRefreshing(false);
      inFlight.current = false;
    }
  }, [selection, range, onLogout]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(load, 30_000);
    return () => clearInterval(id);
  }, [autoRefresh, load]);

  const filtered = useMemo(() => {
    if (!rows) return [];
    const cutoff = rangeCutoff(range);
    if (!cutoff) return rows;
    return rows.filter((r) => new Date(r.createdAt) >= cutoff);
  }, [rows, range]);

  const stats = useMemo(() => {
    const dayAgo = subHours(new Date(), 24);
    const withSat = filtered.filter(
      (r) => r.signals.satisfaction !== undefined
    );
    const withSent = filtered.filter((r) => r.signals.sentiment !== undefined);
    const negative = withSent.filter(
      (r) => r.signals.sentiment === "negative"
    );
    const withDuration = filtered.filter((r) => r.durationMs !== null);
    return {
      avgDurationMs:
        withDuration.length > 0
          ? withDuration.reduce((a, r) => a + (r.durationMs ?? 0), 0) /
            withDuration.length
          : null,
      total: filtered.length,
      last24h: filtered.filter((r) => new Date(r.createdAt) >= dayAgo).length,
      avgSatisfaction:
        withSat.length > 0
          ? withSat.reduce((a, r) => a + (r.signals.satisfaction ?? 0), 0) /
            withSat.length
          : null,
      negativePct:
        withSent.length > 0
          ? Math.round((negative.length / withSent.length) * 100)
          : null,
      flagged: filtered.filter((r) => r.signals.flagged).length,
    };
  }, [filtered]);

  const chartDays = range === "24h" ? 2 : range === "7d" ? 7 : 30;

  if (rows === null && !error) {
    return (
      <>
        <AuroraBackdrop />
        <div className="flex min-h-screen items-center justify-center">
          <div className="fade-up text-center">
            <div className="logo-orb float-slow mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl">
              <SignalIcon size={30} style={{ color: "#06281e" }} />
            </div>
            <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-[#3b82f6]" />
            <p className="text-sm text-[var(--text-dim)]">
              Pulling calls &amp; insight results for {selection.assistantName}…
            </p>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <AuroraBackdrop />
      <div className="mx-auto max-w-[1600px] px-4 pb-6 sm:px-6">
        <header className="glass-header sticky top-0 z-40 -mx-4 mb-8 flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:-mx-6 sm:px-6">
          <div className="flex items-center gap-4">
            <div className="logo-orb flex h-12 w-12 items-center justify-center rounded-2xl">
              <SignalIcon size={22} style={{ color: "#06281e" }} />
            </div>
            <div>
              <div className="flex items-baseline gap-2.5">
                <h1 className="aurora-text text-xl font-bold tracking-tight">
                  {selection.assistantName}
                </h1>
                <a
                  href={assistantPortalUrl(selection.assistantId)}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-md border border-[#3b82f6]/40 bg-[#3b82f6]/10 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[var(--blue-text)]"
                >
                  TELNYX ↗
                </a>
              </div>
              <p className="text-xs text-[var(--text-dim)]">
                Assistant Monitor · Conversation Insights
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {error && (
              <span className="max-w-xs truncate rounded-full border border-[#ef4444]/40 bg-[#ef4444]/10 px-3 py-1.5 text-xs text-[var(--err-text)]">
                {error}
              </span>
            )}
            {lastUpdated && (
              <span className="hidden text-xs tabular-nums text-[var(--text-dim)] lg:inline">
                Updated{" "}
                {lastUpdated.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </span>
            )}
            <div className="glass-inner flex overflow-hidden rounded-xl p-0.5">
              {RANGES.map((r) => (
                <button
                  key={r.key}
                  onClick={() => setRange(r.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    range === r.key
                      ? "bg-[#3b82f6]/25 text-[var(--text)]"
                      : "text-[var(--text-dim)] hover:text-[var(--text)]"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <label className="glass-inner flex cursor-pointer items-center gap-2 px-3 py-2 text-xs text-[var(--text-dim)]">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#3b82f6]"
              />
              Auto 30s
            </label>
            <button
              onClick={load}
              disabled={refreshing}
              className="btn-refresh flex items-center gap-2 px-4 py-2 text-xs font-semibold"
            >
              <svg
                className={`h-3.5 w-3.5 ${refreshing ? "spin-slow" : ""}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                <path d="M21 3v6h-6" />
              </svg>
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
            <button
              onClick={() =>
                downloadCsv(
                  `${selection.assistantName.replace(/[^a-z0-9-]+/gi, "-").toLowerCase()}-calls-${range}.csv`,
                  buildCsv(filtered)
                )
              }
              disabled={filtered.length === 0}
              className="glass-inner px-3 py-2 text-xs font-semibold text-[var(--text-dim)] hover:text-[var(--text)] disabled:opacity-50"
            >
              Export CSV
            </button>
            <button
              onClick={onChangeAssistant}
              className="glass-inner px-3 py-2 text-xs font-semibold text-[var(--text-dim)] hover:text-[var(--text)]"
            >
              Change assistant
            </button>
            <button
              onClick={onLogout}
              className="glass-inner px-3 py-2 text-xs font-semibold text-[var(--text-dim)] hover:text-[var(--text)]"
            >
              Log out
            </button>
            <ThemeToggle />
          </div>
        </header>

        <StatCards stats={stats} />

        <div className="mt-6">
          <Charts rows={filtered} days={chartDays} />
        </div>

        <Breakdown rows={filtered} />

        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
          <FlaggedList rows={filtered} onSelect={setExpandedId} />
          <div className="xl:col-span-2">
            <CallsTable
              rows={filtered}
              expandedId={expandedId}
              onToggle={setExpandedId}
            />
          </div>
        </div>

        <footer className="mt-10 pb-6 text-center text-xs text-[var(--text-faint)]">
          Powered by Telnyx Conversation Insights · monitoring{" "}
          {selection.assistantName} · filtered server-side, paged 100 at a time
          (up to {MAX_CONVERSATIONS} conversations)
        </footer>
      </div>
    </>
  );
}
