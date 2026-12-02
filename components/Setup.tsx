"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { tx } from "@/lib/telnyxClient";
import type { Assistant, InsightGroup, Selection } from "@/lib/types";
import { CheckIcon, LayersIcon, SignalIcon } from "./Icons";

function GroupCard({
  group,
  selected,
  linked,
  onToggle,
}: {
  group: InsightGroup;
  selected: boolean;
  linked: boolean;
  onToggle: () => void;
}) {
  const insights = group.insights ?? [];
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      onClick={onToggle}
      className={`insight-group-card glass-inner block w-full p-4 text-left transition ${
        selected
          ? "ring-2 ring-[#3b82f6]/70"
          : "hover:ring-1 hover:ring-[var(--line-strong)]"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="block truncate text-sm font-semibold">
            {group.name}
          </span>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {linked && (
              <span className="rounded-md bg-[#00c08b]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ok-text)]">
                linked to assistant
              </span>
            )}
            <span className="rounded-md bg-[var(--chip-bg)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--text-faint)]">
              {insights.length} insight{insights.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>
        <span
          aria-hidden="true"
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
            selected
              ? "border-[#3b82f6] bg-[#3b82f6] text-white"
              : "border-[var(--line-strong)] bg-transparent text-transparent"
          }`}
        >
          <CheckIcon size={12} strokeWidth={3} />
        </span>
      </div>
      {insights.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {insights.map((ins) => (
            <span
              key={ins.id}
              className="rounded-md border border-[var(--line)] bg-[var(--chip-bg)] px-1.5 py-0.5 text-[10px] text-[var(--text-dim)]"
            >
              {ins.name}
            </span>
          ))}
        </div>
      ) : (
        <p className="mt-2.5 text-[11px] text-[var(--text-faint)]">
          no insights in group
        </p>
      )}
    </button>
  );
}

export default function Setup({
  onDone,
  onLogout,
}: {
  onDone: (sel: Selection) => void;
  onLogout: () => void;
}) {
  const [assistants, setAssistants] = useState<Assistant[] | null>(null);
  const [groups, setGroups] = useState<InsightGroup[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [groupIds, setGroupIds] = useState<Set<string>>(new Set());
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [a, g] = await Promise.all([
          tx("ai/assistants"),
          tx("ai/conversations/insight-groups"),
        ]);
        if (cancelled) return;
        setAssistants(a?.data ?? []);
        setGroups(g?.data ?? []);
      } catch (e: any) {
        if (!cancelled) setError(e?.message ?? "Failed to load account data");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const groupById = useMemo(() => {
    const m = new Map<string, InsightGroup>();
    for (const g of groups ?? []) m.set(g.id, g);
    return m;
  }, [groups]);

  const chosenAssistant = useMemo(
    () => (assistants ?? []).find((a) => a.id === chosen) ?? null,
    [assistants, chosen]
  );

  function pickAssistant(a: Assistant) {
    setChosen(a.id);
    const linked = a.insight_settings?.insight_group_id;
    const next = new Set<string>();
    if (linked && groupById.has(linked)) next.add(linked);
    setGroupIds(next);
    // On narrow screens the config panel sits below the assistant list;
    // bring it into view so the next step is obvious.
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      requestAnimationFrame(() => {
        panelRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    }
  }

  function toggleGroup(id: string) {
    setGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function start() {
    if (!chosenAssistant) return;
    onDone({
      assistantId: chosenAssistant.id,
      assistantName: chosenAssistant.name || chosenAssistant.id,
      groupIds: Array.from(groupIds),
    });
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <div className="glass-card fade-up max-w-md p-6 text-center">
          <p className="mb-4 text-sm text-[var(--err-text)]">{error}</p>
          <button
            onClick={onLogout}
            className="btn-refresh px-5 py-2.5 text-sm font-semibold"
          >
            Use a different key
          </button>
        </div>
      </div>
    );
  }

  if (!assistants || !groups) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="fade-up text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-[#3b82f6]" />
          <p className="text-sm text-[var(--text-dim)]">
            Loading assistants &amp; insight groups…
          </p>
        </div>
      </div>
    );
  }

  const linkedId = chosenAssistant?.insight_settings?.insight_group_id ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <header className="fade-up mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="logo-orb flex h-12 w-12 items-center justify-center rounded-2xl">
            <SignalIcon size={22} style={{ color: "#06281e" }} />
          </div>
          <div>
            <h1 className="aurora-text text-xl font-bold tracking-tight">
              Pick an assistant to monitor
            </h1>
            <p className="text-xs text-[var(--text-dim)]">
              {assistants.length} assistants · {groups.length} insight groups on
              this account
            </p>
          </div>
        </div>
        <button
          onClick={onLogout}
          className="glass-inner px-4 py-2 text-xs font-semibold text-[var(--text-dim)] hover:text-[var(--text)]"
        >
          Log out
        </button>
      </header>

      {assistants.length === 0 && (
        <div className="glass-card fade-up p-8 text-center text-sm text-[var(--text-dim)]">
          This account has no AI assistants yet. Create one in the Telnyx
          portal, then come back.
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {assistants.map((a, i) => {
            const linked = a.insight_settings?.insight_group_id;
            const linkedName = linked
              ? groupById.get(linked)?.name ?? "Unknown group"
              : null;
            const active = chosen === a.id;
            return (
              <button
                key={a.id}
                onClick={() => pickAssistant(a)}
                className={`glass-card glass-hover fade-up p-5 text-left transition ${
                  active ? "ring-2 ring-[#3b82f6]/70" : ""
                }`}
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold">
                      {a.name || "(unnamed assistant)"}
                    </h2>
                    <p className="mt-1 truncate font-mono text-[10px] text-[var(--text-faint)]">
                      {a.id}
                    </p>
                  </div>
                  {active && (
                    <span className="pop-in rounded-full bg-[#3b82f6]/20 px-2 py-0.5 text-[10px] font-bold text-[var(--blue-text)]">
                      SELECTED
                    </span>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                  {a.model && (
                    <span className="rounded-md border border-[#3b82f6]/30 bg-[#3b82f6]/10 px-1.5 py-0.5 text-[var(--blue-text)]">
                      {a.model}
                    </span>
                  )}
                  {linkedName ? (
                    <span className="rounded-md border border-[#00c08b]/30 bg-[#00c08b]/10 px-1.5 py-0.5 text-[var(--ok-text)]">
                      insights: {linkedName}
                    </span>
                  ) : (
                    <span className="rounded-md border border-[var(--line)] bg-[var(--chip-bg)] px-1.5 py-0.5 text-[var(--text-faint)]">
                      no insight group linked
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div
          ref={panelRef}
          className="setup-config-panel scroll-mt-6 lg:sticky lg:top-6"
        >
          {chosenAssistant ? (
            <div className="glass-card fade-up p-6">
              <div className="flex items-center gap-2">
                <LayersIcon size={14} className="text-[var(--text-dim)]" />
                <h2 className="text-sm font-semibold">
                  Insight groups to render
                </h2>
              </div>
              <p className="mb-4 mt-1 text-xs text-[var(--text-dim)]">
                The assistant&apos;s linked group is preselected. Add any other
                groups whose insight results you want shown on the dashboard.
              </p>
              {groups.length === 0 ? (
                <p className="text-xs text-[var(--text-faint)]">
                  No insight groups on this account — insight results will show
                  by raw insight id.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
                  {groups.map((g) => (
                    <GroupCard
                      key={g.id}
                      group={g}
                      selected={groupIds.has(g.id)}
                      linked={g.id === linkedId}
                      onToggle={() => toggleGroup(g.id)}
                    />
                  ))}
                </div>
              )}
              <button
                onClick={start}
                className="btn-refresh mt-5 w-full px-6 py-3 text-sm font-semibold"
              >
                Start monitoring {chosenAssistant.name || "assistant"} →
              </button>
            </div>
          ) : (
            assistants.length > 0 && (
              <div className="glass-card fade-up hidden p-6 text-center lg:block">
                <div className="glass-inner mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl">
                  <LayersIcon size={18} className="text-[var(--text-dim)]" />
                </div>
                <p className="text-xs text-[var(--text-dim)]">
                  Select an assistant to choose which insight groups to render
                  on its dashboard.
                </p>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
