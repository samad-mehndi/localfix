import type { TicketStatus } from "@localfix/shared";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  awaiting_approval: "Awaiting approval",
  closed: "Closed",
};

const STATUS_STYLES: Record<TicketStatus, string> = {
  open: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  in_progress: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  awaiting_approval: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  closed: "bg-muted text-muted-foreground",
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  return <Badge className={cn(STATUS_STYLES[status])}>{STATUS_LABELS[status]}</Badge>;
}
