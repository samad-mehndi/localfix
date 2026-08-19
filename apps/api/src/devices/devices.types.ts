import type { Device } from "@prisma/client";

// Deliberately minimal -- this module exists only to back the ticket
// creation device picker (Day 6). Full asset management (CRUD, API keys,
// hostname/os/ip/heartbeat detail) is Day 7/8.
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
