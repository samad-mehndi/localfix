-- ============================================================
-- LocalFix - PostgreSQL Schema v1
-- Multi-tenant IT operations platform for SMBs
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto"; -- gen_random_uuid()

-- ---------- Enums ----------

CREATE TYPE platform_role   AS ENUM ('admin', 'technician');
CREATE TYPE org_role        AS ENUM ('owner', 'employee');
CREATE TYPE device_category AS ENUM ('network', 'computer', 'printer', 'pos', 'server', 'other');
CREATE TYPE device_status   AS ENUM ('online', 'warning', 'offline', 'unmonitored');
CREATE TYPE ticket_status   AS ENUM ('open', 'in_progress', 'awaiting_approval', 'closed');
CREATE TYPE ticket_priority AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE ticket_source   AS ENUM ('user_reported', 'auto_alert');
CREATE TYPE event_type      AS ENUM ('created', 'status_changed', 'priority_changed',
                                     'comment', 'assigned', 'unassigned',
                                     'attachment_added', 'alert_linked', 'approved');
CREATE TYPE metric_name     AS ENUM ('cpu_pct', 'mem_pct', 'disk_pct', 'latency_ms');
CREATE TYPE alert_status    AS ENUM ('firing', 'resolved');

-- ---------- Tenancy ----------

CREATE TABLE organizations (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        TEXT NOT NULL,
    slug        TEXT NOT NULL UNIQUE,          -- richardson-dental
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Users are global. Business users get access to orgs through
-- org_memberships. Technicians/admins are platform-level and have
-- platform_role set instead (they are not members of any org).
CREATE TABLE users (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email          CITEXT NOT NULL UNIQUE,
    password_hash  TEXT NOT NULL,              -- argon2id
    full_name      TEXT NOT NULL,
    platform_role  platform_role,              -- NULL for regular business users
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE org_memberships (
    user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id  UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    role             org_role NOT NULL DEFAULT 'employee',
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, organization_id)
);

CREATE INDEX idx_memberships_org ON org_memberships(organization_id);

-- ---------- Auth ----------

CREATE TABLE refresh_tokens (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash   TEXT NOT NULL UNIQUE,         -- sha256 of the opaque token
    expires_at   TIMESTAMPTZ NOT NULL,
    revoked_at   TIMESTAMPTZ,
    replaced_by  UUID REFERENCES refresh_tokens(id),  -- rotation chain
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_refresh_user ON refresh_tokens(user_id);

-- ---------- Assets ----------

CREATE TABLE devices (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id    UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name               TEXT NOT NULL,           -- Reception-PC-01
    category           device_category NOT NULL DEFAULT 'other',
    hostname           TEXT,
    os                 TEXT,
    ip_address         INET,
    status             device_status NOT NULL DEFAULT 'unmonitored',
    agent_version      TEXT,
    last_heartbeat_at  TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, name)
);

CREATE INDEX idx_devices_org ON devices(organization_id);
CREATE INDEX idx_devices_heartbeat ON devices(last_heartbeat_at)
    WHERE status <> 'unmonitored';              -- offline-detection job scans this

-- Per-device agent credentials, separate table so keys can rotate
-- without touching the device row. Store only the hash.
CREATE TABLE device_api_keys (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id   UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    key_prefix  TEXT NOT NULL,                  -- first 8 chars, for lookup/display
    key_hash    TEXT NOT NULL,                  -- sha256 of full key
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at  TIMESTAMPTZ
);

CREATE UNIQUE INDEX idx_api_keys_active
    ON device_api_keys(device_id) WHERE revoked_at IS NULL;  -- one live key per device
CREATE INDEX idx_api_keys_prefix ON device_api_keys(key_prefix);

-- ---------- Ticketing ----------

CREATE TABLE tickets (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id   UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    device_id         UUID REFERENCES devices(id) ON DELETE SET NULL,
    created_by        UUID REFERENCES users(id) ON DELETE SET NULL,  -- NULL = system/alert
    assigned_to       UUID REFERENCES users(id) ON DELETE SET NULL,  -- technician
    title             TEXT NOT NULL,
    description       TEXT,
    source            ticket_source NOT NULL DEFAULT 'user_reported',
    status            ticket_status NOT NULL DEFAULT 'open',
    priority          ticket_priority NOT NULL DEFAULT 'medium',
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at       TIMESTAMPTZ,               -- work done, awaiting approval
    closed_at         TIMESTAMPTZ
);

CREATE INDEX idx_tickets_org_status ON tickets(organization_id, status);
CREATE INDEX idx_tickets_device ON tickets(device_id);
CREATE INDEX idx_tickets_assignee ON tickets(assigned_to) WHERE status <> 'closed';

-- Append-only audit trail. Never UPDATE or DELETE rows here.
-- The ticket detail timeline renders straight from this table.
CREATE TABLE ticket_events (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ticket_id   UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    actor_id    UUID REFERENCES users(id) ON DELETE SET NULL,  -- NULL = system
    type        event_type NOT NULL,
    payload     JSONB NOT NULL DEFAULT '{}',   -- {"from":"open","to":"in_progress"}
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_events_ticket ON ticket_events(ticket_id, created_at);

CREATE TABLE attachments (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id    UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    uploaded_by  UUID REFERENCES users(id) ON DELETE SET NULL,
    s3_key       TEXT NOT NULL,
    file_name    TEXT NOT NULL,
    mime_type    TEXT NOT NULL,
    size_bytes   BIGINT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Monitoring ----------

-- High-volume append-only table. BIGINT identity, no UUID overhead.
-- A nightly job deletes rows older than the retention window (e.g. 14 days).
CREATE TABLE metrics (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    device_id     UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    cpu_pct       REAL,
    mem_pct       REAL,
    disk_pct      REAL,
    latency_ms    REAL,
    uptime_s      BIGINT,
    collected_at  TIMESTAMPTZ NOT NULL,         -- agent clock
    received_at   TIMESTAMPTZ NOT NULL DEFAULT now()  -- server clock
);

-- Serves both "latest reading" and "chart last 24h" queries.
CREATE INDEX idx_metrics_device_time ON metrics(device_id, collected_at DESC);

-- ---------- Alerting ----------

-- org-scoped rules override platform defaults (organization_id IS NULL).
CREATE TABLE alert_rules (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id  UUID REFERENCES organizations(id) ON DELETE CASCADE,  -- NULL = default
    metric           metric_name NOT NULL,
    threshold        REAL NOT NULL,              -- fire when value >= threshold
    sustained_s      INT NOT NULL DEFAULT 0,     -- must hold this long before firing
    priority         ticket_priority NOT NULL DEFAULT 'high',
    cooldown_s       INT NOT NULL DEFAULT 3600,  -- min gap between re-fires
    is_enabled       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Resolution (§3.3, "org rules override platform defaults per metric") only
-- makes sense if there's at most one rule per scope per metric -- enforced
-- here, not just assumed by the app.
CREATE UNIQUE INDEX idx_alert_rules_org_metric
    ON alert_rules(organization_id, metric) WHERE organization_id IS NOT NULL;
CREATE UNIQUE INDEX idx_alert_rules_default_metric
    ON alert_rules(metric) WHERE organization_id IS NULL;

CREATE TABLE alerts (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id    UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    rule_id      UUID NOT NULL REFERENCES alert_rules(id) ON DELETE CASCADE,
    ticket_id    UUID REFERENCES tickets(id) ON DELETE SET NULL,
    status       alert_status NOT NULL DEFAULT 'firing',
    peak_value   REAL,
    started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at  TIMESTAMPTZ
);

-- THE dedup mechanism: the database itself guarantees at most one
-- firing alert per (device, rule). Concurrent workers can both try
-- to insert; one wins, the other gets a unique violation and moves on.
CREATE UNIQUE INDEX idx_alerts_one_firing
    ON alerts(device_id, rule_id) WHERE status = 'firing';

CREATE INDEX idx_alerts_device ON alerts(device_id, started_at DESC);
