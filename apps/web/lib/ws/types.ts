import type { DeviceStatus } from "@localfix/shared";
import type { PublicTicket } from "../api/types";

export interface DeviceStatusChangedEvent {
  deviceId: string;
  status: DeviceStatus;
  previousStatus: DeviceStatus;
  lastHeartbeatAt: string;
}

export type TicketUpdatedEvent = PublicTicket;
