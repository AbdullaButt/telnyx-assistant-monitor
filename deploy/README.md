# Deployment targets and lifecycle

The app is a stock Next.js 14 project with `output: "standalone"`, **no
database, no required environment variables, and no external services**. Any
platform that runs Node 20+ or an OCI container can host it. The Telnyx API
key is supplied by each user in the browser at runtime and is never stored
server-side, so there are no secrets to provision on any target.

| Target | Effort | Notes |
| --- | --- | --- |
| [Vercel / PaaS](#vercel--paas) | one click | Import the repo, done |
| [Render](#render) | one click | Uses the bundled `render.yaml` |
| [Docker](#docker) | one command | Multi-stage, non-root image |
| [Docker Compose](#docker-compose) | one command | Read-only FS, healthcheck |
| [Bare Node / VM](#bare-node--vm) | minutes | Standalone bundle, no server-side `npm install` |
| [pm2 / systemd](#pm2--systemd) | minutes | Process supervision on a VM |
| [Reverse proxy / subpath](#reverse-proxy--subpath) | minutes | `BASE_PATH` build, nginx example |
| [Kubernetes](#kubernetes) | standard | Probe `GET /api/health` |

## Environment variables (all optional)

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | Listen port | `3000` |
| `HOSTNAME` | Bind address for the standalone server | `0.0.0.0` in Docker |
| `BASE_PATH` | Serve under a subpath, e.g. `/monitor`. **Build-time**: set it for `npm run build` | none |

## Vercel / PaaS

Standard Next.js build; nothing to configure.

- **Vercel**: import the repository, or use the Deploy button in the main
  README.
- **Railway / Fly.io / Heroku-likes**: point them at the repo; they detect
  Next.js (or use the Dockerfile) and only need `PORT`.

## Render

`render.yaml` in the repo root defines a Docker web service with the
`/api/health` healthcheck. Use the Deploy to Render button in the main README
or create a Blueprint instance from the repo.

## Docker

```bash
docker build -t assistant-monitor .
docker run -p 3000:3000 assistant-monitor
```

Multi-stage image, runs as a non-root user on the Next.js standalone output.
For a subpath deployment pass the base path at build time:

```bash
docker build --build-arg BASE_PATH=/monitor -t assistant-monitor .
```

## Docker Compose

```bash
docker compose up --build
```

Adds a read-only root filesystem, `no-new-privileges`, tmpfs `/tmp`, restart
policy, and a `/api/health` healthcheck.

## Bare Node / VM

Requires Node.js 20.9+ on the server, or build locally and ship only the
standalone bundle (no `node_modules` install on the server):

```bash
# on the build machine
npm ci && npm run build
tar czf app.tar.gz -C .next/standalone . && tar rf app.tar.gz public
# copy .next/static into .next/ alongside server.js on the host, then:
PORT=3000 node server.js
```

Or the simple route, entirely on the server:

```bash
npm ci && npm run build && PORT=3000 npm start
```

## pm2 / systemd

Run the standalone server under your supervisor of choice:

```bash
PORT=3000 pm2 start server.js --name assistant-monitor && pm2 save
```

```ini
# /etc/systemd/system/assistant-monitor.service
[Unit]
Description=Telnyx Assistant Monitor
After=network.target

[Service]
WorkingDirectory=/opt/assistant-monitor
Environment=PORT=3000 NODE_ENV=production
ExecStart=/usr/bin/node server.js
Restart=on-failure
User=www-data

[Install]
WantedBy=multi-user.target
```

## Reverse proxy / subpath

Build with the subpath baked in, then proxy the prefix through unchanged:

```bash
BASE_PATH=/monitor npm run build
```

```nginx
location /monitor {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Terminate **TLS at the proxy** (plus HSTS). For internal-only use, put it
behind your SSO / reverse-proxy auth — the app has no user accounts; access to
the page is access to the "paste an API key" form.

## Kubernetes

Use the Docker image and wire both probes to the unauthenticated health
endpoint:

```yaml
livenessProbe:
  httpGet: { path: /api/health, port: 3000 }
readinessProbe:
  httpGet: { path: /api/health, port: 3000 }
```

## Updates and teardown

The app is stateless: updating is replacing the build (or image) and
restarting; teardown is stopping the process. Nothing is persisted
server-side — user API keys live only in each visitor's browser
`sessionStorage`.
