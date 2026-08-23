import type {
  DeviceCategory,
  DeviceStatus,
  EventType,
  MetricName,
  OrgRole,
  PlatformRole,
  TicketPriority,
  TicketSource,
  TicketStatus,
} from "@localfix/shared";

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  platformRole: PlatformRole | null;
}

export interface MyOrganization {
  id: string;
  name: string;
  slug: string;
  role: OrgRole;
}

export interface DeviceSummary {
  id: string;
  name: string;
  category: DeviceCategory;
  status: DeviceStatus;
}

export interface Device {
  id: string;
  organizationId: string;
  name: string;
  category: DeviceCategory;
  hostname: string | null;
  os: string | null;
  ipAddress: string | null;
  status: DeviceStatus;
  agentVersion: string | null;
  lastHeartbeatAt: string | null;
  createdAt: string;
}

export interface MetricSeriesPoint {
  bucketStart: string;
  cpuPct: number | null;
  memPct: number | null;
  diskPct: number | null;
}

export interface PublicTicket {
  id: string;
  organizationId: string;
  deviceId: string | null;
  createdBy: string | null;
  assignedTo: string | null;
  title: string;
  description: string | null;
  source: TicketSource;
  status: TicketStatus;
  priority: TicketPriority;
  createdAt: string;
  resolvedAt: string | null;
  closedAt: string | null;
}

export interface TicketEventSummary {
  id: number;
  actorId: string | null;
  type: EventType;
  payload: unknown;
  createdAt: string;
}

export interface AttachmentSummary {
  id: string;
  uploadedBy: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface ResolvedAlertRule {
  ruleId: string;
  metric: MetricName;
  threshold: number;
  sustainedS: number;
  priority: TicketPriority;
  cooldownS: number;
  isEnabled: boolean;
  isOverride: boolean;
}

export interface TicketDetail extends PublicTicket {
  events: TicketEventSummary[];
  attachments: AttachmentSummary[];
}
