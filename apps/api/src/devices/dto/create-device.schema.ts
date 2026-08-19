import { DEVICE_CATEGORIES } from "@localfix/shared";
import { z } from "zod";

// status/agentVersion/lastHeartbeatAt are deliberately not accepted here
// -- they're system-managed fields the future ingest endpoint (Day 8)
// populates from real agent heartbeats, not something an owner sets by
// hand.
export const createDeviceSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  category: z.enum(DEVICE_CATEGORIES).default("other"),
  hostname: z.string().trim().max(255).optional(),
  os: z.string().trim().max(255).optional(),
  ipAddress: z.string().ip("Must be a valid IPv4 or IPv6 address").optional(),
});

export type CreateDeviceDto = z.infer<typeof createDeviceSchema>;
