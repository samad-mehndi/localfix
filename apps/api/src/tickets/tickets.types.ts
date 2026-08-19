import type { Attachment, Ticket, TicketEvent } from "@prisma/client";

export interface PublicTicket {
  id: string;
  organizationId: string;
  deviceId: string | null;
  createdBy: string | null;
  assignedTo: string | null;
  title: string;
  description: string | null;
  source: Ticket["source"];
  status: Ticket["status"];
  priority: Ticket["priority"];
  createdAt: Date;
  resolvedAt: Date | null;
  closedAt: Date | null;
}

export function toPublicTicket(ticket: Ticket): PublicTicket {
  return {
    id: ticket.id,
    organizationId: ticket.organizationId,
    deviceId: ticket.deviceId,
    createdBy: ticket.createdBy,
    assignedTo: ticket.assignedTo,
    title: ticket.title,
    description: ticket.description,
    source: ticket.source,
    status: ticket.status,
    priority: ticket.priority,
    createdAt: ticket.createdAt,
    resolvedAt: ticket.resolvedAt,
    closedAt: ticket.closedAt,
  };
}

export interface TicketEventSummary {
  // BigInt doesn't survive JSON.stringify -- narrowed to a plain number,
  // safe well past any event count this app will ever reach.
  id: number;
  actorId: string | null;
  type: TicketEvent["type"];
  payload: unknown;
  createdAt: Date;
}

export function toTicketEventSummary(event: TicketEvent): TicketEventSummary {
  return {
    id: Number(event.id),
    actorId: event.actorId,
    type: event.type,
    payload: event.payload,
    createdAt: event.createdAt,
  };
}

export interface AttachmentSummary {
  id: string;
  uploadedBy: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}

export function toAttachmentSummary(attachment: Attachment): AttachmentSummary {
  return {
    id: attachment.id,
    uploadedBy: attachment.uploadedBy,
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
    sizeBytes: Number(attachment.sizeBytes),
    createdAt: attachment.createdAt,
  };
}

export interface TicketDetail extends PublicTicket {
  events: TicketEventSummary[];
  attachments: AttachmentSummary[];
}
