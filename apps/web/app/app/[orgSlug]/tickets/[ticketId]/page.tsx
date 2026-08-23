"use client";

import { Download } from "lucide-react";
import { use, useCallback, useEffect, useState } from "react";
import { ApproveActions } from "@/components/tickets/approve-actions";
import { CommentBox } from "@/components/tickets/comment-box";
import { EventTimeline } from "@/components/tickets/event-timeline";
import { PriorityBadge } from "@/components/tickets/priority-badge";
import { StatusBadge } from "@/components/tickets/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { listDevices } from "@/lib/api/devices";
import { ApiError } from "@/lib/api/errors";
import { addComment, getAttachmentDownloadUrl, getTicket, updateTicketStatus } from "@/lib/api/tickets";
import type { DeviceSummary, TicketDetail } from "@/lib/api/types";
import { useTicketUpdates } from "@/lib/ws/use-ticket-updates";
import type { TicketUpdatedEvent } from "@/lib/ws/types";
import { useCurrentOrg } from "../../org-context";

export default function TicketDetailPage({ params }: { params: Promise<{ ticketId: string }> }) {
  const { ticketId } = use(params);
  const org = useCurrentOrg();

  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [devices, setDevices] = useState<DeviceSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    return getTicket(org.id, ticketId).then(setTicket);
  }, [org.id, ticketId]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getTicket(org.id, ticketId), listDevices(org.id)])
      .then(([ticketData, deviceData]) => {
        if (cancelled) return;
        setTicket(ticketData);
        setDevices(deviceData);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Failed to load ticket.");
      });
    return () => {
      cancelled = true;
    };
  }, [org.id, ticketId]);

  // Reload rather than merge the pushed fields in place: the event carries
  // only the ticket row, not its events/attachments, and a status change
  // from someone else is exactly the case where the timeline is stale too.
  const handleTicketUpdated = useCallback(
    (event: TicketUpdatedEvent) => {
      if (event.id === ticketId) {
        void reload();
      }
    },
    [ticketId, reload],
  );
  useTicketUpdates(handleTicketUpdated);

  async function handleComment(text: string) {
    await addComment(org.id, ticketId, text);
    await reload();
  }

  async function handleApprove() {
    await updateTicketStatus(org.id, ticketId, "closed");
    await reload();
  }

  async function handleReject() {
    await updateTicketStatus(org.id, ticketId, "in_progress");
    await reload();
  }

  async function handleDownload(attachmentId: string) {
    const { url } = await getAttachmentDownloadUrl(org.id, ticketId, attachmentId);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  if (error) {
    return <p className="text-sm text-destructive">{error}</p>;
  }

  if (!ticket) {
    return <p className="py-12 text-center text-muted-foreground">Loading…</p>;
  }

  const device = ticket.deviceId ? devices.find((d) => d.id === ticket.deviceId) : null;
  const canDecideApproval = ticket.status === "awaiting_approval" && org.role === "owner";

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
        </div>
        <h1 className="text-2xl font-semibold">{ticket.title}</h1>
        {device ? <p className="text-sm text-muted-foreground">Device: {device.name}</p> : null}
        {ticket.description ? <p className="text-sm whitespace-pre-wrap">{ticket.description}</p> : null}
      </div>

      {canDecideApproval ? <ApproveActions onApprove={handleApprove} onReject={handleReject} /> : null}

      {ticket.attachments.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Attachments</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {ticket.attachments.map((attachment) => (
              <div key={attachment.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{attachment.fileName}</span>
                <Button variant="ghost" size="sm" onClick={() => handleDownload(attachment.id)}>
                  <Download className="size-4" />
                  Download
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Separator />

      <div>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground">Timeline</h2>
        <EventTimeline events={ticket.events} />
      </div>

      <CommentBox onSubmit={handleComment} />
    </div>
  );
}
