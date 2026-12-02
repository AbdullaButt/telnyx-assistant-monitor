# Security

## Threat model & mitigations

### API key custody
- The Telnyx API key is entered by the user and held **only in the browser's
  `sessionStorage`** for the lifetime of the tab session. It is never written
  to disk, env files, cookies, localStorage, server-side state, or logs.
- The key is sent to this app's own proxy per-request via the `x-telnyx-key`
  header and forwarded to Telnyx as an `Authorization: Bearer` header. The
  server keeps no cache or state keyed by the key (raw or hashed).
- The key is never placed in URLs, so it cannot leak via request logs,
  referrers, or browser history.
- The proxy validates the key's **format** (`^KEY[A-Za-z0-9_]{10,128}$`) and
  rejects malformed values with `400` before any upstream call. Key values are
  never echoed in errors or responses.
- "Log out" clears the key and assistant selection from the browser.

### SSRF
- The proxy (`/api/telnyx/[...path]`) does **not** forward arbitrary paths.
  It resolves requests against an explicit allowlist of exact upstream routes:
  - `GET /v2/ai/assistants`
  - `GET /v2/ai/conversations` (only `limit` and `order` query params, both
    strictly validated)
  - `GET /v2/ai/conversations/insight-groups`
  - `GET /v2/ai/conversations/{uuid}/conversations-insights`
  - `GET /v2/ai/conversations/{uuid}/messages`
- Conversation ids must match a strict UUID regex; anything else returns
  `400`. The upstream URL is reconstructed from validated parts — the raw
  client path/query is never concatenated into the upstream request.
- The upstream base URL is hardcoded to `https://api.telnyx.com`; no URL,
  host, or scheme is ever accepted from the client. Only `GET` is exposed.

### CSRF
- Proxy routes require the custom `x-telnyx-key` header, which cannot be sent
  by cross-site forms and forces a CORS preflight (which this app never
  answers) for cross-site XHR — inherently CSRF-resistant.
- Additionally, `Sec-Fetch-Site` (must be `same-origin`/`none`) and `Origin`
  (must match `Host`) are verified when present; cross-site requests get `403`.

### XSS / untrusted output
- All Telnyx-sourced data (assistant names, transcripts, insight results,
  metadata) is treated as untrusted and rendered exclusively as React text
  nodes, which escape by construction. The codebase contains **no**
  `dangerouslySetInnerHTML`, `eval`, or `new Function`.
- Insight `result` strings are parsed with `JSON.parse` inside try/catch and
  rendered as data, never executed.
- A strict `Content-Security-Policy` is set (see `next.config.mjs`):
  `default-src 'self'`, `connect-src 'self'`, `frame-ancestors 'none'`,
  `object-src 'none'`. `'unsafe-inline'` is required for `script-src` and
  `style-src` because Next.js 14 injects inline hydration scripts and inline
  styles; adopt a nonce-based CSP if your deployment demands removing it.

### Clickjacking
- `frame-ancestors 'none'` plus `X-Frame-Options: DENY`.

### Rate limiting / abuse
- Proxy routes apply an in-memory per-IP token bucket (120 req/min → `429`).
  This is per-process best-effort protection; serious deployments should also
  rate-limit at the edge (reverse proxy / WAF / CDN).

### Error handling
- Upstream Telnyx error bodies are **not** relayed. The proxy returns the
  upstream status code plus a generic message only.
- The server logs no request payloads, headers, or keys.

## What this app deliberately does NOT do
- No database and no server-side persistence of any kind.
- No storage of API keys (server or disk) or call/transcript data.
- No telemetry (`NEXT_TELEMETRY_DISABLED=1` in all scripts and the Docker
  image).
- No write operations against the Telnyx API — the proxy is GET-only.

## Deployment recommendations
- Terminate **TLS at a reverse proxy** (nginx/Caddy/ALB) in front of the app
  and enable HSTS there; the API key transits each browser→server request.
- For internal use, put the app behind **SSO / reverse-proxy authentication**
  (e.g. oauth2-proxy, Cloudflare Access, Tailscale) — the app itself has no
  user accounts.
- Run the container as shipped: non-root user, read-only filesystem
  (`docker-compose.yml` sets `read_only: true` and `no-new-privileges`).
- Apply edge rate limiting in addition to the built-in per-IP limiter.

## Dependency audit
- `npm audit --omit=dev` is clean at the time of writing (0 advisories for
  production dependencies). Re-run it when updating dependencies; document
  any accepted advisories here.
