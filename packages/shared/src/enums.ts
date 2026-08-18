export const PLATFORM_ROLES = ["admin", "technician"] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const ORG_ROLES = ["owner", "employee"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const DEVICE_CATEGORIES = ["network", "computer", "printer", "pos", "server", "other"] as const;
export type DeviceCategory = (typeof DEVICE_CATEGORIES)[number];

export const DEVICE_STATUSES = ["online", "warning", "offline", "unmonitored"] as const;
export type DeviceStatus = (typeof DEVICE_STATUSES)[number];

export const TICKET_STATUSES = ["open", "in_progress", "awaiting_approval", "closed"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_PRIORITIES = ["low", "medium", "high", "critical"] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_SOURCES = ["user_reported", "auto_alert"] as const;
export type TicketSource = (typeof TICKET_SOURCES)[number];

export const EVENT_TYPES = [
  "created",
  "status_changed",
  "priority_changed",
  "comment",
  "assigned",
  "unassigned",
  "attachment_added",
  "alert_linked",
  "approved",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const METRIC_NAMES = ["cpu_pct", "mem_pct", "disk_pct", "latency_ms"] as const;
export type MetricName = (typeof METRIC_NAMES)[number];

export const ALERT_STATUSES = ["firing", "resolved"] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];
