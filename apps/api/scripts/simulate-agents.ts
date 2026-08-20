// Simulates real agents (Day 9) reporting heartbeats, so the ingest
// pipeline can be exercised without hand-writing curl commands or waiting
// for a real machine. Talks to a real Postgres (issuing/rotating device
// API keys the same way DeviceApiKeysService does) and a real running API
// (POSTs actual HTTP heartbeats through the real auth/rate-limit/ingest
// path) -- this is deliberately NOT a shortcut that writes metrics rows
// directly.
//
// Standalone script (same pattern as prisma/seed.ts): plain PrismaClient,
// no Nest DI, no envSchema -- just enough config to talk to the DB and
// the running API.
import "dotenv/config";
import { randomBytes, createHash } from "node:crypto";
import { PrismaClient, type DeviceStatus } from "@prisma/client";

const prisma = new PrismaClient();

const API_BASE_URL = process.env.API_BASE_URL ?? `http://localhost:${process.env.PORT ?? 4000}`;
// The real per-key ingest rate limit is 10 requests/60s (IngestController).
// Faster than ~6.5s here and a long-running simulator would start tripping
// its own rate limit -- 10s stays comfortably under that while still being
// far snappier than a real agent's 30s cadence.
const INTERVAL_MS = Number(process.env.SIMULATE_INTERVAL_MS ?? 10000);
const AGENT_VERSION = "0.1.0-simulated";

interface SimulatedDevice {
  deviceId: string;
  deviceName: string;
  orgName: string;
  key: string;
  os: string;
  cpuPct: number;
  memPct: number;
  diskPct: number;
  latencyMs: number;
  uptimeS: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// Small bounded random walk per tick -- reads as a real machine's load
// drifting, not white noise.
function drift(value: number, magnitude: number, min: number, max: number): number {
  return clamp(value + (Math.random() - 0.5) * magnitude, min, max);
}

// Same revoke-then-create dance as DeviceApiKeysService.issue -- duplicated
// here rather than imported, matching prisma/seed.ts's precedent of
// standalone scripts talking to Prisma directly instead of importing the
// compiled Nest module graph.
async function issueKey(deviceId: string): Promise<string> {
  const raw = randomBytes(32).toString("base64url");
  const key = `lfx_${raw}`;
  const keyPrefix = raw.slice(0, 8);
  const keyHash = createHash("sha256").update(key).digest("hex");

  await prisma.$transaction(async (tx) => {
    await tx.deviceApiKey.updateMany({ where: { deviceId, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.deviceApiKey.create({ data: { deviceId, keyPrefix, keyHash } });
  });

  return key;
}

// 'unmonitored' devices in the seed data (printers, scanners) represent
// hardware that doesn't run an agent at all -- everything else is fair
// game, including the seed's deliberately-long-offline device, since a
// real agent starting up on it would legitimately bring it back online.
const MONITORABLE_STATUSES: DeviceStatus[] = ["online", "warning", "offline"];

async function loadDevices(): Promise<SimulatedDevice[]> {
  const devices = await prisma.device.findMany({
    where: { status: { in: MONITORABLE_STATUSES } },
    include: { organization: true },
    orderBy: { name: "asc" },
  });

  const simulated: SimulatedDevice[] = [];
  for (const device of devices) {
    const key = await issueKey(device.id);
    simulated.push({
      deviceId: device.id,
      deviceName: device.name,
      orgName: device.organization.name,
      key,
      os: device.os ?? "Windows 11",
      cpuPct: 10 + Math.random() * 40,
      memPct: 20 + Math.random() * 40,
      diskPct: 30 + Math.random() * 40,
      latencyMs: 5 + Math.random() * 20,
      uptimeS: Math.floor(Math.random() * 7 * 24 * 60 * 60),
    });
  }
  return simulated;
}

async function sendHeartbeat(sim: SimulatedDevice): Promise<{ status: DeviceStatus } | { error: string }> {
  sim.cpuPct = drift(sim.cpuPct, 15, 1, 99);
  sim.memPct = drift(sim.memPct, 8, 5, 97);
  sim.diskPct = drift(sim.diskPct, 2, 5, 98);
  sim.latencyMs = drift(sim.latencyMs, 5, 1, 200);
  sim.uptimeS += Math.round(INTERVAL_MS / 1000);

  const res = await fetch(`${API_BASE_URL}/ingest/heartbeat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${sim.key}` },
    body: JSON.stringify({
      collectedAt: new Date().toISOString(),
      cpuPct: Math.round(sim.cpuPct * 10) / 10,
      memPct: Math.round(sim.memPct * 10) / 10,
      diskPct: Math.round(sim.diskPct * 10) / 10,
      latencyMs: Math.round(sim.latencyMs * 10) / 10,
      uptimeS: sim.uptimeS,
      os: sim.os,
      agentVersion: AGENT_VERSION,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    return { error: `HTTP ${res.status}: ${body}` };
  }
  return (await res.json()) as { status: DeviceStatus };
}

async function main(): Promise<void> {
  console.log(`Simulating agents against ${API_BASE_URL}, every ${INTERVAL_MS}ms`);

  const devices = await loadDevices();
  if (devices.length === 0) {
    console.log("No monitorable devices found -- run `pnpm prisma:seed` first.");
    await prisma.$disconnect();
    return;
  }
  console.log(`Issued fresh API keys for ${devices.length} devices, starting heartbeat loop...\n`);

  let stopped = false;
  const tick = async () => {
    if (stopped) return;
    await Promise.all(
      devices.map(async (sim) => {
        const result = await sendHeartbeat(sim);
        const line = `[${sim.orgName}] ${sim.deviceName}`;
        if ("error" in result) {
          console.log(`${line}: FAILED -- ${result.error}`);
        } else {
          console.log(`${line}: ${result.status} (cpu ${sim.cpuPct.toFixed(0)}% mem ${sim.memPct.toFixed(0)}%)`);
        }
      }),
    );
    console.log("");
  };

  await tick();
  const interval = setInterval(() => void tick(), INTERVAL_MS);

  const shutdown = async () => {
    stopped = true;
    clearInterval(interval);
    console.log("\nStopping simulator...");
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
