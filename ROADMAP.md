# LocalFix - 20-Day Build Roadmap

8 hours/day, Claude Code writing most code, you reviewing and directing.
Daily rhythm: ~5-6h build+review, ~1h understanding pass (close the editor,
explain today's code out loud, trace one request end to end), ~1h update
ARCHITECTURE.md and write tomorrow's specs/prompts.

Rule: end every day at a demoable state. Hand-write the three load-bearing
pieces yourself: OrgGuard (Day 4), agent heartbeat loop (Day 9), alert
dedup/cooldown logic (Day 14).

---

## WEEK 1 — Foundation, Auth, Core Ticketing

### Day 1 — Repo, infra, schema
- pnpm + turborepo monorepo per ARCHITECTURE.md §7; Next.js and NestJS skeletons.
- docker-compose: Postgres 16 + Redis 7. Env handling with zod-validated config.
- Prisma models from localfix-schema.sql; first migration; verify all 14 tables.
- GitHub repo + CI: lint, typecheck, build.
- **Demoable:** `docker compose up`, API health endpoint, blank web app, migrated DB.
- **Understand:** every table and why each index exists.

### Day 2 — Auth core
- Register/login with argon2id; access JWT (15 min); refresh token rotation
  with reuse detection (chain revocation); httpOnly cookie handling.
- JwtGuard + RolesGuard (platform_role). Rate limit /auth/* via Redis.
- Unit tests: rotation, reuse-detection.
- **Demoable:** curl through register → login → refresh → logout.
- **Understand:** why org roles are NOT in the JWT; what token reuse means.

### Day 3 — Orgs, memberships, seed
- Organizations + org_memberships CRUD (org creation is ops-only).
- Seed script v1: 3 orgs (Richardson Dental, ABC Law, Green Bowl), users in
  each role, 20+ devices.
- **Demoable:** seeded DB; membership endpoints working.

### Day 4 — Tenant isolation (HAND-WRITE OrgGuard)
- You write OrgGuard yourself: verifies membership (or platform role) for
  /orgs/:orgId routes, attaches orgId to request context.
- Refactor services to take orgId as explicit first argument. Convention test:
  a spec that fails if a tenant-scoped endpoint returns another org's rows.
- **Demoable:** user from org A gets 403/404 on org B's resources, proven by tests.
- **Understand:** this is your #1 interview answer on multi-tenancy.

### Day 5 — Ticket lifecycle
- Tickets module: create, list (filters: status/priority/device), detail,
  status transitions (open → in_progress → awaiting_approval → closed),
  owner approval step, assignment to technician.
- Every mutation writes ticket_events in the same transaction. Timeline
  endpoint renders from events.
- S3 presigned upload for attachments (or MinIO locally).
- **Demoable:** full ticket lifecycle via API with an event timeline.
- **Understand:** why events are append-only; transaction boundaries.

## WEEK 2 — Business Portal UI, Assets, Agent Begins

### Day 6 — Business portal: shell + tickets UI
- Login flow, org switcher, /app/[orgSlug] layout (sidebar, health header).
- Tickets: list, create (device picker, photo upload), detail with timeline,
  approve-resolution action.
- **Demoable:** employee reports an issue with a photo from the browser.

### Day 7 — Asset management UI
- Device registry grouped by category (matches the spec mockup), device detail
  page: status, OS, IP, last check-in, ticket history.
- Device CRUD for owners; seed data makes it look alive.
- **Demoable:** the Richardson Dental asset tree from your spec, live.

### Day 8 — Ingest endpoint + API keys
- Device API key issue/rotate/revoke (shown once, hash stored, prefix lookup).
- POST /ingest/heartbeat: key auth, zod-validate payload, insert metrics,
  update device status + last_heartbeat_at. Rate limit per key.
- Simulate agents: a script that POSTs fake heartbeats for seeded devices.
- **Demoable:** device status flips online via curl with a real key.
- **Understand:** why keys are hashed; why ingest auth ≠ user auth.

### Day 9 — Go agent (HAND-WRITE the heartbeat loop)
- Go module: config file, metric collection (gopsutil), and YOUR loop:
  30s ticker, timeout, retry with jittered backoff, buffer of failed payloads
  flushed on reconnect.
- Cross-compile; run on your laptop for real.
- **Demoable:** your actual laptop reporting real CPU/memory/disk to LocalFix.
- **Understand:** every line of the loop; what happens when wifi drops.

### Day 10 — Agent on real fleet + metrics UI
- Deploy agent to 2-3 real devices (old PC, Raspberry Pi). Fix what breaks
  (paths, permissions, arch differences, clocks). This is the day of real bugs.
- Device detail: recharts graphs for CPU/mem/disk over 24h.
- **Demoable:** live charts from physical machines.

## WEEK 3 — Real-Time, Offline Detection, Alerts

### Day 11 — WebSockets
- socket.io gateway, Redis adapter, JWT handshake auth, rooms: org:{id},
  tech:{userId}, ops. Heartbeat pipeline publishes status changes.
- Web: live device status + live ticket updates without refresh.
- **Demoable:** two browsers, one org each; unplug the Pi, watch only the
  right dashboard react.
- **Understand:** why Redis pub/sub is needed (multi-instance), room strategy.

### Day 12 — BullMQ + offline detection
- Queues per ARCHITECTURE.md §6. offline-check every 60s (uses the partial
  index on last_heartbeat_at). metrics-retention nightly.
- Worker idempotency + retry/backoff conventions. Bull Board for inspection.
- **Demoable:** kill an agent → device offline on dashboard within ~90s.
- **Understand:** idempotency; what happens if a worker runs twice.

### Day 13 — Alert rules
- alert_rules CRUD: platform defaults + org overrides (resolution order).
- evaluate-alerts worker triggered per heartbeat (jobId=deviceId to dedupe
  bursts): threshold + sustained_s evaluation against recent metrics.
- **Demoable:** rule editor UI; evaluation visibly running in Bull Board.

### Day 14 — Auto-tickets (HAND-WRITE dedup/cooldown)
- YOUR code: INSERT firing alert → on unique violation, cooldown check →
  else create auto ticket (source='auto_alert') + events + link, one
  transaction. Alert auto-resolves when metric recovers; ticket stays open.
- Tests: two workers racing produce exactly one alert and one ticket.
- **Demoable THE demo:** fill your laptop disk → critical ticket appears on
  the dashboard in ~30s, untouched by humans.
- **Understand:** deepest topic of the project; DB constraint as the dedup
  mechanism, not app code.

### Day 15 — Buffer / catch-up day
- Reserved for Week 2-3 spillover (there will be some). If clear: alert
  banner UX, ticket auto-priority from rule, WS toast notifications.
- **Demoable:** everything above, but stable.

## WEEK 4 — Portals, Deploy, Story

### Day 16 — Technician portal
- /tech: today's assigned tickets sorted by priority, mobile-friendly detail
  (status updates, notes, photo upload, resolution summary), history.
  No maps/routing in v1.
- **Demoable:** phone-sized window: technician works a ticket end to end.

### Day 17 — Ops dashboard
- /ops: fleet counts (healthy/warning/critical), open tickets, businesses,
  technician assignment view, org management, platform alert defaults.
- **Demoable:** the operations mockup from your spec, live.

### Day 18 — Deploy
- Railway/Fly.io: Postgres, Redis, api, web; S3 for attachments; domains,
  HTTPS, env config, migrations in CI, seed on demo env.
- Point real agents at production.
- **Demoable:** public URL, real devices reporting to it.

### Day 19 — Hardening + polish
- Rate-limit checks, audit of tenant scoping (run the convention test suite),
  empty states, loading states, error toasts, mobile pass on business portal.
- Fix the demo-critical papercuts first.
- **Demoable:** someone else can click around without you steering.

### Day 20 — The story
- README: problem, architecture diagram, the three flows, screenshots.
- 2-minute demo video: report ticket → live status → kill agent → offline →
  fill disk → auto ticket. Practice the narration; this is your interview.
- Resume bullets + a short "how it works" writeup for interviews.
- **Demoable:** the repo sells itself.

---

## Milestones
- **Day 5:** working multi-tenant helpdesk (API)
- **Day 10:** real machines monitored, charts live
- **Day 14:** the killer demo works
- **Day 18:** deployed publicly
- **Day 20:** shipped, documented, rehearsed

## Scope guardrails (v1.1 backlog, do NOT build now)
Maps/routing, invoices, email notifications, AI ticket summarization,
Timescale/partitioning, AWS migration, mobile apps, SLA tracking beyond
a simple counter.
