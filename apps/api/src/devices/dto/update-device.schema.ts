import { DEVICE_CATEGORIES } from "@localfix/shared";
import { z } from "zod";

// Same exclusions as create -- status/agentVersion/lastHeartbeatAt stay
// system-managed even on edit.
export const updateDeviceSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(200).optional(),
    category: z.enum(DEVICE_CATEGORIES).optional(),
    hostname: z.string().trim().max(255).nullable().optional(),
    os: z.string().trim().max(255).nullable().optional(),
    ipAddress: z.string().ip("Must be a valid IPv4 or IPv6 address").nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: "At least one field must be provided" });

export type UpdateDeviceDto = z.infer<typeof updateDeviceSchema>;
