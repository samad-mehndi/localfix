import { z } from "zod";

// Never trust the agent's clock for anything but audit trail (ARCHITECTURE.md
// §9) -- collectedAt is stored alongside the server's own receivedAt, but
// last_heartbeat_at (used for offline detection, Day 12) is stamped from
// receivedAt, not this value.
//
// Metric fields are optional -- a real agent occasionally fails to sample
// one (e.g. latency_ms if the ping times out), and that shouldn't fail
// the whole heartbeat.
export const heartbeatSchema = z.object({
  collectedAt: z.string().datetime(),
  cpuPct: z.number().min(0).max(100).optional(),
  memPct: z.number().min(0).max(100).optional(),
  diskPct: z.number().min(0).max(100).optional(),
  latencyMs: z.number().min(0).optional(),
  uptimeS: z.number().int().min(0).optional(),
  os: z.string().trim().min(1).max(255).optional(),
  agentVersion: z.string().trim().min(1).max(50).optional(),
});

export type HeartbeatDto = z.infer<typeof heartbeatSchema>;
