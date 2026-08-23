import type { DeviceStatus } from "@prisma/client";
import type { PublicTicket } from "../tickets/tickets.types";

export interface DeviceStatusChangedEvent {
  deviceId: string;
  status: DeviceStatus;
  previousStatus: DeviceStatus;
  lastHeartbeatAt: string;
}

export type TicketUpdatedEvent = PublicTicket;
