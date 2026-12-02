# Telnyx Assistant Monitor

A small self-hostable web app for monitoring the calls of a **Telnyx AI
assistant** using [Conversation Insights](https://developers.telnyx.com/docs/inference/ai-assistants).

Log in with your own Telnyx API key, pick one of your assistants and the
insight group(s) you care about, and get a live dashboard:

- **Stat cards** — total calls, calls in the last 24 h, average satisfaction
  and % negative sentiment (when your insights produce those fields), and a
  flagged-call count.
- **Charts** — call volume per day, sentiment over time (stacked bars) and a
  satisfaction trend line when those signals exist in your insight results.
- **Flagged for attention** — calls with negative sentiment, `resolved: false`,
  `breach_detected: true`, or high/critical severity.
- **Calls table** — time, from/to, called tools, insight status and key
  signals. Expand any row for every parsed insight field plus the full call
  transcript.
- Auto-refresh (30 s), date range selector (24 h / 7 d / 30 d / all).

Insight results are rendered **generically**: whatever JSON your insights
produce is shown as labeled fields (booleans as yes/no badges, enums as
badges, text as text). No specific schema is assumed — the sentiment /
satisfaction / resolved / breach / severity signals are opportunistic
heuristics that only appear when matching keys exist in your results.

## Running it

Requires Node.js 20.9+.

```bash
npm install
npm run build
PORT=3000 npm start
```

Then open http://localhost:3000, paste a Telnyx API key
(portal → **API Keys**), pick an assistant and go. For development use
`npm run dev`. A no-auth health endpoint lives at `/api/health`.

### Docker

```bash
docker compose up --build
# or
docker build -t assistant-monitor . && docker run -p 3000:3000 assistant-monitor
```

The image is multi-stage, runs as a non-root user on Next.js standalone
output, and the compose file mounts the filesystem read-only.

## Security model

- Your API key is held **only in the browser's `sessionStorage`** for the
  current tab session. It is never written to disk, environment files, logs,
  or cookies. Logging out clears it.
- Every Telnyx call is proxied through this app's own `/api/telnyx/*` route
  (to avoid CORS); the key is forwarded per-request via the `x-telnyx-key`
  header and discarded. The proxy enforces a strict **allowlist** of GET-only
  Telnyx AI endpoints with validated path segments and query params (SSRF
  hardening), verifies same-origin, rate-limits per IP, and sanitizes
  upstream errors.
- Strict security headers (CSP, `X-Frame-Options: DENY`, `nosniff`,
  `Referrer-Policy: no-referrer`, minimal `Permissions-Policy`) are applied
  to all responses. Telemetry is disabled.
- **TLS/HSTS belong at your reverse proxy** — deploy behind HTTPS, and behind
  SSO/reverse-proxy auth for internal use.

See [SECURITY.md](./SECURITY.md) for the full threat model.

## Requirements on the Telnyx side

Works with any Telnyx account that has:

- one or more **AI assistants** that have taken calls, and
- one or more **insight groups** with insights assigned (the assistant's
  linked group is detected and preselected automatically).

The dashboard scans the newest 200 conversations on the account and filters
to the chosen assistant; per-conversation insight results are fetched with
bounded concurrency and cached in the browser.
