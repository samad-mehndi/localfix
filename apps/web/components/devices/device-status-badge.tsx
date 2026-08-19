import type { DeviceStatus } from "@localfix/shared";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const STATUS_LABELS: Record<DeviceStatus, string> = {
  online: "Online",
  warning: "Warning",
  offline: "Offline",
  unmonitored: "Unmonitored",
};

const STATUS_STYLES: Record<DeviceStatus, string> = {
  online: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  warning: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  offline: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  unmonitored: "bg-muted text-muted-foreground",
};

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  return <Badge className={cn(STATUS_STYLES[status])}>{STATUS_LABELS[status]}</Badge>;
}
