import type { TicketPriority, TicketStatus } from "@localfix/shared";
import { apiFetch } from "./client";
import type { AttachmentSummary, PublicTicket, TicketDetail, TicketEventSummary } from "./types";

export interface TicketFilters {
  status?: TicketStatus;
  priority?: TicketPriority;
  deviceId?: string;
}

function buildQuery(filters: TicketFilters): string {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.deviceId) params.set("deviceId", filters.deviceId);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function listTickets(orgId: string, filters: TicketFilters = {}): Promise<PublicTicket[]> {
  return apiFetch<PublicTicket[]>(`/orgs/${orgId}/tickets${buildQuery(filters)}`);
}

export interface CreateTicketInput {
  title: string;
  description?: string;
  deviceId?: string;
  priority?: TicketPriority;
}

export function createTicket(orgId: string, input: CreateTicketInput): Promise<PublicTicket> {
  return apiFetch<PublicTicket>(`/orgs/${orgId}/tickets`, { method: "POST", body: input });
}

export function getTicket(orgId: string, ticketId: string): Promise<TicketDetail> {
  return apiFetch<TicketDetail>(`/orgs/${orgId}/tickets/${ticketId}`);
}

export function updateTicketStatus(orgId: string, ticketId: string, status: TicketStatus): Promise<PublicTicket> {
  return apiFetch<PublicTicket>(`/orgs/${orgId}/tickets/${ticketId}/status`, { method: "PATCH", body: { status } });
}

export function addComment(orgId: string, ticketId: string, text: string): Promise<TicketEventSummary> {
  return apiFetch<TicketEventSummary>(`/orgs/${orgId}/tickets/${ticketId}/comments`, {
    method: "POST",
    body: { text },
  });
}

export interface PresignedUpload {
  uploadUrl: string;
  s3Key: string;
}

export function presignAttachment(orgId: string, ticketId: string, fileName: string, sizeBytes: number): Promise<PresignedUpload> {
  return apiFetch<PresignedUpload>(`/orgs/${orgId}/tickets/${ticketId}/attachments/presign`, {
    method: "POST",
    body: { fileName, sizeBytes },
  });
}

export function confirmAttachment(orgId: string, ticketId: string, s3Key: string, fileName: string): Promise<AttachmentSummary> {
  return apiFetch<AttachmentSummary>(`/orgs/${orgId}/tickets/${ticketId}/attachments/confirm`, {
    method: "POST",
    body: { s3Key, fileName },
  });
}

export function getAttachmentDownloadUrl(orgId: string, ticketId: string, attachmentId: string): Promise<{ url: string }> {
  return apiFetch<{ url: string }>(`/orgs/${orgId}/tickets/${ticketId}/attachments/${attachmentId}/download`);
}

// The presigned URL isn't authenticated against our API -- no bearer
// token, no cookie, just a direct PUT of the file bytes to MinIO/S3.
export async function uploadToPresignedUrl(uploadUrl: string, file: File): Promise<void> {
  const res = await fetch(uploadUrl, { method: "PUT", body: file });
  if (!res.ok) {
    throw new Error(`Upload failed with status ${res.status}`);
  }
}
