import type { Device } from "@prisma/client";

// Minimal shape -- backs the ticket-creation device picker (Day 6) and
// the category-grouped registry tree (Day 7), neither of which need the
// full record.
export interface DeviceSummary {
  id: string;
  name: string;
  category: Device["category"];
  status: Device["status"];
}

export function toDeviceSummary(device: Device): DeviceSummary {
  return {
    id: device.id,
    name: device.name,
    category: device.category,
    status: device.status,
  };
}

// The full record -- device detail page. agentVersion/lastHeartbeatAt
// stay null until Day 8's ingest endpoint starts writing them.
export interface PublicDevice {
  id: string;
  organizationId: string;
  name: string;
  category: Device["category"];
  hostname: string | null;
  os: string | null;
  ipAddress: string | null;
  status: Device["status"];
  agentVersion: string | null;
  lastHeartbeatAt: Date | null;
  createdAt: Date;
}

export function toPublicDevice(device: Device): PublicDevice {
  return {
    id: device.id,
    organizationId: device.organizationId,
    name: device.name,
    category: device.category,
    hostname: device.hostname,
    os: device.os,
    ipAddress: device.ipAddress,
    status: device.status,
    agentVersion: device.agentVersion,
    lastHeartbeatAt: device.lastHeartbeatAt,
    createdAt: device.createdAt,
  };
}
