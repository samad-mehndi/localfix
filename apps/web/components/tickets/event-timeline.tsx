import type { TicketStatus } from "@localfix/shared";
import { useAuth } from "@/lib/auth/auth-context";
import type { TicketEventSummary } from "@/lib/api/types";

const STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  awaiting_approval: "Awaiting approval",
  closed: "Closed",
};

function payloadOf(event: TicketEventSummary): Record<string, unknown> {
  return (event.payload ?? {}) as Record<string, unknown>;
}

// No backend endpoint resolves a user id to a display name for the
// business portal (deliberately -- not asked for), so events are
// described relative to the viewer ("You") rather than a fabricated name.
function describeEvent(event: TicketEventSummary, actor: string): string {
  const payload = payloadOf(event);

  switch (event.type) {
    case "created":
      return `${actor} created this ticket`;
    case "status_changed": {
      const from = payload.from as TicketStatus | undefined;
      const to = payload.to as TicketStatus | undefined;
      return `${actor} changed status: ${from ? STATUS_LABELS[from] : "?"} → ${to ? STATUS_LABELS[to] : "?"}`;
    }
    case "approved":
      return `${actor} approved and closed this ticket`;
    case "assigned":
      return `${actor} assigned a technician`;
    case "unassigned":
      return `${actor} unassigned this ticket`;
    case "attachment_added":
      return `${actor} attached ${typeof payload.fileName === "string" ? payload.fileName : "a file"}`;
    case "priority_changed":
      return `${actor} changed the priority`;
    case "alert_linked":
      return "Linked to an automatically detected alert";
    default:
      return `${actor} updated this ticket`;
  }
}

export function EventTimeline({ events }: { events: TicketEventSummary[] }) {
  const { user } = useAuth();

  if (events.length === 0) {
    return <p className="text-sm text-muted-foreground">No activity yet.</p>;
  }

  return (
    <ol className="flex flex-col gap-3">
      {events.map((event) => {
        const isYou = event.actorId !== null && event.actorId === user?.id;
        const actor = event.actorId === null ? "System" : isYou ? "You" : "Someone";

        if (event.type === "comment") {
          const text = typeof payloadOf(event).text === "string" ? (payloadOf(event).text as string) : "";
          return (
            <li key={event.id} className="rounded-lg border bg-muted/30 p-3">
              <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{actor}</span>
                <span>{new Date(event.createdAt).toLocaleString()}</span>
              </div>
              <p className="text-sm whitespace-pre-wrap">{text}</p>
            </li>
          );
        }

        return (
          <li key={event.id} className="flex items-baseline justify-between gap-4 border-l-2 border-border pl-3 text-sm">
            <span className="text-muted-foreground">{describeEvent(event, actor)}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{new Date(event.createdAt).toLocaleString()}</span>
          </li>
        );
      })}
    </ol>
  );
}
