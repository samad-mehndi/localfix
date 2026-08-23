"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import type { TicketPriority, TicketStatus } from "@localfix/shared";
import { Button } from "@/components/ui/button";
import { TicketFilters } from "@/components/tickets/ticket-filters";
import { TicketList } from "@/components/tickets/ticket-list";
import { ApiError } from "@/lib/api/errors";
import { listTickets } from "@/lib/api/tickets";
import type { PublicTicket } from "@/lib/api/types";
import { useTicketUpdates } from "@/lib/ws/use-ticket-updates";
import type { TicketUpdatedEvent } from "@/lib/ws/types";
import { useCurrentOrg } from "../org-context";

function TicketsPageContent() {
  const org = useCurrentOrg();
  const searchParams = useSearchParams();
  const [tickets, setTickets] = useState<PublicTicket[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const status = searchParams.get("status") as TicketStatus | null;
  const priority = searchParams.get("priority") as TicketPriority | null;

  useEffect(() => {
    let cancelled = false;
    setTickets(null);
    setError(null);
    listTickets(org.id, { status: status ?? undefined, priority: priority ?? undefined })
      .then((data) => {
        if (!cancelled) setTickets(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Failed to load tickets.");
      });
    return () => {
      cancelled = true;
    };
  }, [org.id, status, priority]);

  const handleTicketUpdated = useCallback(
    (event: TicketUpdatedEvent) => {
      setTickets((current) => {
        if (current === null) return current;

        const exists = current.some((ticket) => ticket.id === event.id);
        if (exists) {
          return current.map((ticket) => (ticket.id === event.id ? event : ticket));
        }

        // A brand-new ticket (just created) -- only splice it into the
        // list if it actually matches the active filters, otherwise a
        // filtered view would show a ticket that shouldn't be there.
        const matchesFilters = (!status || event.status === status) && (!priority || event.priority === priority);
        return matchesFilters ? [event, ...current] : current;
      });
    },
    [status, priority],
  );
  useTicketUpdates(handleTicketUpdated);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Tickets</h1>
        <Button
          nativeButton={false}
          render={
            <Link href={`/app/${org.slug}/tickets/new`}>
              <Plus className="size-4" />
              New ticket
            </Link>
          }
        />
      </div>
      <TicketFilters />
      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : tickets === null ? (
        <p className="py-12 text-center text-muted-foreground">Loading…</p>
      ) : (
        <TicketList tickets={tickets} orgSlug={org.slug} />
      )}
    </div>
  );
}

export default function TicketsPage() {
  return (
    <Suspense fallback={<p className="py-12 text-center text-muted-foreground">Loading…</p>}>
      <TicketsPageContent />
    </Suspense>
  );
}
