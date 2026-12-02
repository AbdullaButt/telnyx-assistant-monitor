import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Hardcoded upstream. Never derived from client input.
const TELNYX_BASE = "https://api.telnyx.com/v2";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY_RE = /^KEY[A-Za-z0-9_]{10,128}$/;

// ─── Rate limiting: in-memory per-IP token bucket ────────────────────────────
const RATE_LIMIT = 120; // requests
const RATE_WINDOW_MS = 60_000; // per minute

interface Bucket {
  tokens: number;
  updatedAt: number;
}
const buckets = new Map<string, Bucket>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  // Opportunistic prune to bound memory.
  if (buckets.size > 10_000) {
    buckets.forEach((b, k) => {
      if (now - b.updatedAt > RATE_WINDOW_MS * 2) buckets.delete(k);
    });
  }
  let b = buckets.get(ip);
  if (!b) {
    b = { tokens: RATE_LIMIT, updatedAt: now };
    buckets.set(ip, b);
  }
  // Refill proportionally to elapsed time.
  const elapsed = now - b.updatedAt;
  b.tokens = Math.min(RATE_LIMIT, b.tokens + (elapsed / RATE_WINDOW_MS) * RATE_LIMIT);
  b.updatedAt = now;
  if (b.tokens < 1) return true;
  b.tokens -= 1;
  return false;
}

function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

// ─── Route allowlist ─────────────────────────────────────────────────────────
// Returns the exact upstream path to call, or null if not allowed.
// The upstream URL is reconstructed from validated parts only; the raw
// client-supplied path/query is never forwarded.
function resolveUpstream(
  segments: string[],
  searchParams: URLSearchParams
): string | null {
  // GET /v2/ai/assistants
  if (segments.length === 2 && segments[0] === "ai" && segments[1] === "assistants") {
    return "/ai/assistants";
  }

  // GET /v2/ai/conversations/insight-groups
  if (
    segments.length === 3 &&
    segments[0] === "ai" &&
    segments[1] === "conversations" &&
    segments[2] === "insight-groups"
  ) {
    return "/ai/conversations/insight-groups";
  }

  // GET /v2/ai/conversations  (validated query params only)
  if (segments.length === 2 && segments[0] === "ai" && segments[1] === "conversations") {
    const qs = new URLSearchParams();
    let bad = false;
    searchParams.forEach((value, key) => {
      if (key === "limit") {
        if (!/^\d{1,3}$/.test(value) || Number(value) < 1 || Number(value) > 500) bad = true;
        else qs.set("limit", value);
      } else if (key === "offset") {
        if (!/^\d{1,5}$/.test(value)) bad = true;
        else qs.set("offset", value);
      } else if (key === "order") {
        if (!/^created_at\.(asc|desc)$/.test(value)) bad = true;
        else qs.set("order", value);
      } else if (key === "metadata->assistant_id") {
        // PostgREST-style server-side filter: eq.<assistant id>
        if (!/^eq\.assistant-[0-9a-f-]{36}$/i.test(value)) bad = true;
        else qs.set("metadata->assistant_id", value);
      } else if (key === "created_at") {
        // PostgREST-style date filter: gte.<ISO 8601 UTC timestamp>
        if (!/^gte\.\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/.test(value)) bad = true;
        else qs.set("created_at", value);
      } else {
        bad = true; // unknown query param → reject
      }
    });
    if (bad) return null;
    const s = qs.toString();
    return `/ai/conversations${s ? `?${s}` : ""}`;
  }

  // GET /v2/recordings?filter[call_leg_id]={uuid}  (recording playback)
  if (segments.length === 1 && segments[0] === "recordings") {
    let legId: string | null = null;
    let bad = false;
    searchParams.forEach((value, key) => {
      if (key === "filter[call_leg_id]" && UUID_RE.test(value)) {
        legId = value.toLowerCase();
      } else {
        bad = true; // only this one filter is allowed
      }
    });
    if (bad || !legId) return null;
    const qs = new URLSearchParams();
    qs.set("filter[call_leg_id]", legId);
    return `/recordings?${qs.toString()}`;
  }

  // GET /v2/ai/conversations/{uuid}/conversations-insights
  // GET /v2/ai/conversations/{uuid}/messages
  if (
    segments.length === 4 &&
    segments[0] === "ai" &&
    segments[1] === "conversations" &&
    UUID_RE.test(segments[2]) &&
    (segments[3] === "conversations-insights" || segments[3] === "messages")
  ) {
    return `/ai/conversations/${segments[2].toLowerCase()}/${segments[3]}`;
  }

  return null;
}

// ─── Handler ─────────────────────────────────────────────────────────────────
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> }
) {
  const params = await ctx.params;
  // CSRF / cross-site hardening. The custom x-telnyx-key header already makes
  // these routes CSRF-resistant (forces a CORS preflight cross-site); on top
  // of that, verify same-origin via Sec-Fetch-Site / Origin when present.
  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return NextResponse.json({ error: "Cross-site requests are not allowed" }, { status: 403 });
  }
  const origin = req.headers.get("origin");
  if (origin) {
    let originHost: string | null = null;
    try {
      originHost = new URL(origin).host;
    } catch {
      originHost = null;
    }
    const host = req.headers.get("host");
    if (!originHost || !host || originHost !== host) {
      return NextResponse.json({ error: "Cross-site requests are not allowed" }, { status: 403 });
    }
  }

  if (rateLimited(clientIp(req))) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again shortly." },
      { status: 429, headers: { "retry-after": "30" } }
    );
  }

  const key = req.headers.get("x-telnyx-key");
  if (!key) {
    return NextResponse.json({ error: "Missing x-telnyx-key header" }, { status: 401 });
  }
  if (!KEY_RE.test(key)) {
    // Reject malformed keys before any upstream call. Never echo the value.
    return NextResponse.json({ error: "Malformed API key" }, { status: 400 });
  }

  const upstreamPath = resolveUpstream(params.path ?? [], req.nextUrl.searchParams);
  if (!upstreamPath) {
    return NextResponse.json({ error: "Path not allowed" }, { status: 400 });
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${TELNYX_BASE}${upstreamPath}`, {
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "Could not reach the Telnyx API" }, { status: 502 });
  }

  if (!upstream.ok) {
    // Sanitize upstream errors: status + generic message only; never relay
    // raw upstream bodies (they could echo request details).
    const generic =
      upstream.status === 401 || upstream.status === 403
        ? "Telnyx rejected the API key or permissions"
        : upstream.status === 404
          ? "Resource not found"
          : upstream.status === 429
            ? "Telnyx rate limit reached"
            : "Telnyx API error";
    return NextResponse.json(
      { error: generic, status: upstream.status },
      { status: upstream.status }
    );
  }

  const body = await upstream.text();
  return new NextResponse(body, {
    status: upstream.status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
