"use client";

import { TICKET_PRIORITIES, TICKET_STATUSES } from "@localfix/shared";
import type { TicketPriority, TicketStatus } from "@localfix/shared";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrentOrg } from "@/app/app/[orgSlug]/org-context";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  awaiting_approval: "Awaiting approval",
  closed: "Closed",
};

const PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

const ALL = "all";

export function TicketFilters() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const org = useCurrentOrg();

  const status = searchParams.get("status") ?? ALL;
  const priority = searchParams.get("priority") ?? ALL;

  function updateParam(key: "status" | "priority", value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value === ALL) {
      params.delete(key);
    } else {
      params.set(key, value);
    }
    const qs = params.toString();
    router.replace(`/app/${org.slug}/tickets${qs ? `?${qs}` : ""}`);
  }

  return (
    <div className="flex gap-2">
      <Select value={status} onValueChange={(value) => updateParam("status", String(value))}>
        <SelectTrigger className="w-44">
          <SelectValue placeholder="All statuses" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All statuses</SelectItem>
          {TICKET_STATUSES.map((value) => (
            <SelectItem key={value} value={value}>
              {STATUS_LABELS[value]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={priority} onValueChange={(value) => updateParam("priority", String(value))}>
        <SelectTrigger className="w-44">
          <SelectValue placeholder="All priorities" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All priorities</SelectItem>
          {TICKET_PRIORITIES.map((value) => (
            <SelectItem key={value} value={value}>
              {PRIORITY_LABELS[value]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
