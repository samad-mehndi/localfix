import Link from "next/link";
import type { PublicTicket } from "@/lib/api/types";
import { PriorityBadge } from "./priority-badge";
import { StatusBadge } from "./status-badge";

export function TicketList({ tickets, orgSlug }: { tickets: PublicTicket[]; orgSlug: string }) {
  if (tickets.length === 0) {
    return <p className="py-12 text-center text-muted-foreground">No tickets match these filters.</p>;
  }

  return (
    <div className="flex flex-col divide-y rounded-lg border">
      {tickets.map((ticket) => (
        <Link
          key={ticket.id}
          href={`/app/${orgSlug}/tickets/${ticket.id}`}
          className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-muted/50"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <span className="truncate font-medium">{ticket.title}</span>
            <span className="text-xs text-muted-foreground">
              {new Date(ticket.createdAt).toLocaleString()}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <PriorityBadge priority={ticket.priority} />
            <StatusBadge status={ticket.status} />
          </div>
        </Link>
      ))}
    </div>
  );
}
