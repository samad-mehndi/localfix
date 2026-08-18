# LocalFix - System Architecture

IT Operations Platform for Small Businesses. Multi-tenant SaaS: businesses manage
devices and support tickets, a monitoring agent streams device health, threshold
alerts auto-create tickets, technicians resolve them.

This file is the source of truth for every Claude Code session. Update it whenever
an architectural decision changes.

---

## 1. High-Level System

```
                          LOCALFIX CLOUD
 ┌────────────────────────────────────────────────────────────┐
 │                                                            │
 │   Next.js (App Router)                                     │
 │   ├── Business Portal   /app/[orgSlug]/...                 │
 │   ├── Technician Portal /tech/...                          │
 │   └── Ops Dashboard     /ops/...                           │
 │            │  HTTPS (REST)          ▲                      │
 │            ▼                        │ WebSocket            │
 │   ┌─────────────────────────────────┴───────┐              │
 │   │              NestJS API                 │              │
 │   │  auth │ orgs │ devices │ tickets │      │              │
 │   │  ingest │ alerts │ ws-gateway │ jobs    │              │
 │   └───────┬───────────────┬─────────────────┘              │
 │           │               │                                │
 │           ▼               ▼                                │
 │      PostgreSQL         Redis                              │
 │      (source of      ├── BullMQ job queue                  │
 │       truth)         └── WS pub/sub (socket.io adapter)    │
 │                                                            │
 └────────────────────────────▲───────────────────────────────┘
                              │ HTTPS POST /ingest/heartbeat
                              │ (per-device API key)
                 ┌────────────┼────────────┐
                 ▼            ▼            ▼
              Agent        Agent        Agent
             (laptop)    (old PC)   (Raspberry Pi)
```

## 2. Components

### 2.1 Web app: Next.js 14+ (App Router, TypeScript)
- Three route groups, one deployment: `/app/[orgSlug]` (business), `/tech`, `/ops`.
- Talks to the API over REST; subscribes to socket.io for live device status,
  ticket updates, and alert notifications.
- Auth: access token (JWT, 15 min) held in memory, refresh token in an
  httpOnly cookie. On 401, silently call /auth/refresh and retry once.
- UI stack: Tailwind + shadcn/ui. Charts: recharts.

### 2.2 API: NestJS (TypeScript)
Modules:
- **auth**: register, login, refresh rotation, logout. Guards: JwtGuard,
  RolesGuard (platform_role), OrgGuard (tenant scoping, see §4).
- **organizations**: CRUD (ops-only for create), membership management.
- **devices**: asset registry CRUD, API key issue/rotate/revoke.
- **tickets**: lifecycle, comments, attachments (S3 presigned upload),
  assignment. Every mutation writes a ticket_events row.
- **ingest**: POST /ingest/heartbeat. Authenticated by device API key,
  NOT by JWT. Validates, stores metrics, updates device status,
  publishes to Redis, enqueues alert evaluation.
- **alerts**: rule CRUD, alert list. Evaluation itself runs in workers.
- **ws**: socket.io gateway. Rooms: `org:{id}`, `tech:{userId}`, `ops`.
- **jobs**: BullMQ queues + workers (see §6).

ORM: Prisma. Validation: zod DTOs at every boundary.

### 2.3 Monitoring agent (Go, single static binary)
- Config file: API base URL + device API key.
- Every 30s: collect cpu_pct, mem_pct, disk_pct, latency_ms (ping to API),
  uptime_s, os, agent_version → POST /ingest/heartbeat.
- Hand-written core loop: ticker, jittered retry with backoff on failure,
  local buffer of last N failed payloads so a flaky network doesn't lose data
  (flushed on reconnect).
- Cross-compiled for windows/amd64, linux/amd64, linux/arm64, darwin/arm64.

### 2.4 PostgreSQL
Source of truth. Schema lives in `localfix-schema.sql` / Prisma migrations.
14 tables: organizations, users, org_memberships, refresh_tokens, devices,
device_api_keys, tickets, ticket_events, attachments, metrics, alert_rules,
alerts (+ enums). Key invariants enforced IN the database:
- one live API key per device (partial unique index)
- at most one firing alert per (device, rule) (partial unique index)
- ticket_events is append-only

### 2.5 Redis
Two jobs: BullMQ backing store, and socket.io adapter pub/sub so WS events
reach clients regardless of which API instance they're connected to.

## 3. Core Data Flows

### 3.1 User-reported ticket
```
Employee submits issue (+ photo, device picked from org's registry)
 → POST /orgs/:orgId/tickets            (OrgGuard scopes to their org)
 → tickets row + ticket_events(created) in one transaction
 → WS emit to org:{id} and ops rooms
 → attachment: client gets S3 presigned URL, uploads direct, confirms
```

### 3.2 Heartbeat
```
Agent POSTs /ingest/heartbeat every 30s
 → resolve key_prefix → verify sha256(key) → device
 → insert metrics row; update devices.last_heartbeat_at, status
 → publish device status to Redis → WS gateway → dashboards
 → enqueue evaluate-alerts job (deduped by device, see §6)
```

### 3.3 Alert → auto ticket (the killer demo)
```
evaluate-alerts worker loads active rules for the device's org
(org rules override platform defaults per metric)
 → threshold breached for sustained_s?
 → INSERT alerts(status='firing')
      unique violation → alert already firing → check cooldown → stop
      success          → create ticket (source='auto_alert', created_by=NULL)
                         + ticket_events + link alert.ticket_id
 → WS emit alert to org + ops rooms
 → metric back below threshold → mark alert resolved (ticket stays open)
```

### 3.4 Offline detection
```
Scheduled BullMQ job every 60s:
scan devices where last_heartbeat_at < now() - 3 intervals
 → status='offline' → WS emit → alert/ticket per offline rule
```

## 4. Multi-Tenancy Model

Shared tables, `organization_id` on every tenant-owned row.

- Org routes are `/orgs/:orgId/...`. OrgGuard verifies the JWT user has an
  org_memberships row for :orgId (or platform_role in admin/technician),
  then attaches `orgId` to the request context.
- Every Prisma query in org-scoped services MUST filter by that orgId.
  Convention: services receive orgId as an explicit first argument. No
  service method on tenant data exists without it.
- Ops sees all. Technicians in v1 have unrestricted org access; OrgGuard
  bypasses the membership check for platform roles. Tighten to
  assignment-scoped access once ticket assignment exists (Day 5).

## 5. Auth Model

- Passwords: argon2id.
- Access token: JWT, 15 min, carries userId + platform_role. Org roles are
  NOT in the token (memberships can change); OrgGuard reads them per request.
- Refresh token: opaque 256-bit random, sha256 stored, 30 days, httpOnly
  cookie. Rotation: each refresh revokes old + issues new, chained via
  replaced_by. Reuse of a revoked token nukes the whole chain (theft signal).
- Device API keys: `lfx_` + 32 random bytes; shown once; sha256 stored;
  key_prefix (first 8 chars) indexed for lookup. Used ONLY by /ingest.
- Rate limits: /auth/* and /ingest/* per-IP + per-key via Redis.

## 6. Background Jobs (BullMQ)

| Queue            | Trigger              | Work                                   |
|------------------|----------------------|----------------------------------------|
| evaluate-alerts  | each heartbeat       | threshold check → alert/ticket (jobId = deviceId, dedupes bursts) |
| offline-check    | repeat every 60s     | mark stale devices offline             |
| metrics-retention| nightly cron         | delete metrics older than 14 days      |
| notifications    | alert/ticket events  | (v1: WS only; email later)             |

Rules: every worker idempotent (safe to run twice), retries with exponential
backoff, failed jobs kept for inspection.

## 7. Repository Layout (monorepo: pnpm + turborepo)

```
localfix/
├── apps/
│   ├── web/          Next.js (all three portals)
│   └── api/          NestJS
├── agent/            Go module (own toolchain, not in pnpm)
├── packages/
│   └── shared/       zod schemas + TS types shared by web and api
├── docker-compose.yml       postgres + redis + api + web (dev)
├── localfix-schema.sql      reference schema
├── ARCHITECTURE.md          this file
└── ROADMAP.md
```

## 8. Deployment (v1)

- Docker images for api and web. docker-compose for dev.
- v1 hosting: Railway or Fly.io (managed Postgres + Redis) to ship fast.
  AWS (ECS + RDS + ElastiCache + S3 + CloudFront) as v1.1 migration; S3 is
  used from day one for attachments either way.
- CI (GitHub Actions): lint, typecheck, test, build, agent cross-compile.
- Seed script creates 3 demo orgs, ~25 devices, ticket history, default
  alert rules. Everything demo-related depends on this.

## 9. Conventions

- TypeScript strict everywhere. zod at every boundary (API DTOs, agent
  payload, env vars).
- All timestamps TIMESTAMPTZ / UTC. Client renders local time.
- API errors: RFC 7807 problem+json shape.
- Never trust agent clock: store collected_at AND received_at.
- Tests: unit tests for guards, alert evaluation, refresh rotation
  (the load-bearing logic). E2E happy path per module with supertest.
