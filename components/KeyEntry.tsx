"use client";

import { useState } from "react";
import { storeKey, tx } from "@/lib/telnyxClient";
import { SignalIcon } from "./Icons";

export default function KeyEntry({ onSuccess }: { onSuccess: () => void }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = key.trim();
    if (!trimmed) return;
    if (!/^KEY[A-Za-z0-9_]{10,128}$/.test(trimmed)) {
      setError(
        "That doesn't look like a Telnyx API key (expected to start with KEY…)."
      );
      return;
    }
    setChecking(true);
    setError(null);
    try {
      await tx("ai/assistants", trimmed);
      storeKey(trimmed);
      onSuccess();
    } catch (err: any) {
      setError(
        err?.status === 400 || err?.status === 401 || err?.status === 403
          ? "That API key was rejected. Check it and try again."
          : err?.message ?? "Could not validate the key."
      );
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="fade-up w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="logo-orb float-slow mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl">
            <SignalIcon size={30} style={{ color: "#06281e" }} />
          </div>
          <h1 className="aurora-text text-2xl font-bold tracking-tight">
            Telnyx Assistant Monitor
          </h1>
          <p className="mt-2 text-sm text-[var(--text-dim)]">
            Monitor your AI assistant&apos;s calls with Conversation Insights
          </p>
        </div>

        <form onSubmit={submit} className="glass-card p-6">
          <label
            htmlFor="apikey"
            className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)]"
          >
            Telnyx API key
          </label>
          <input
            id="apikey"
            type="password"
            autoComplete="off"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="KEY0180…"
            className="w-full rounded-xl border border-[var(--line-strong)] bg-[var(--input-bg)] px-4 py-3 text-sm text-[var(--text)] outline-none transition focus:border-[#3b82f6]/60 focus:ring-2 focus:ring-[#3b82f6]/25"
          />
          {error && (
            <p className="mt-3 rounded-lg border border-[#ef4444]/40 bg-[#ef4444]/10 px-3 py-2 text-xs text-[var(--err-text)]">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={checking || !key.trim()}
            className="btn-refresh mt-4 w-full px-5 py-3 text-sm font-semibold disabled:opacity-60"
          >
            {checking ? "Validating…" : "Connect"}
          </button>
          <p className="mt-4 text-[11px] leading-relaxed text-[var(--text-faint)]">
            Your key stays in this tab&apos;s session storage only — it is
            never stored server-side. It is sent per-request to this app&apos;s
            own proxy and never written to disk, logs, or cookies. Create a key in the{" "}
            <a
              href="https://portal.telnyx.com/#/app/api-keys"
              target="_blank"
              rel="noreferrer"
              className="text-[var(--blue-text)] underline decoration-dotted"
            >
              Telnyx portal
            </a>
            .
          </p>
        </form>
      </div>
    </div>
  );
}
