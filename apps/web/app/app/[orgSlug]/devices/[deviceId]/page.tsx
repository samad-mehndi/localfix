"use client";

import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";
import { CATEGORY_LABELS } from "@/components/devices/device-category";
import { DeviceMetricsCharts } from "@/components/devices/device-metrics-charts";
import { DeviceStatusBadge } from "@/components/devices/device-status-badge";
import { TicketList } from "@/components/tickets/ticket-list";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ApiError } from "@/lib/api/errors";
import { deleteDevice, getDevice } from "@/lib/api/devices";
import { listTickets } from "@/lib/api/tickets";
import type { Device, PublicTicket } from "@/lib/api/types";
import { useDeviceStatusUpdates } from "@/lib/ws/use-device-status";
import type { DeviceStatusChangedEvent } from "@/lib/ws/types";
import { useCurrentOrg } from "../../org-context";

export default function DeviceDetailPage({ params }: { params: Promise<{ deviceId: string }> }) {
  const { deviceId } = use(params);
  const router = useRouter();
  const org = useCurrentOrg();

  const [device, setDevice] = useState<Device | null>(null);
  const [tickets, setTickets] = useState<PublicTicket[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getDevice(org.id, deviceId), listTickets(org.id, { deviceId })])
      .then(([deviceData, ticketData]) => {
        if (cancelled) return;
        setDevice(deviceData);
        setTickets(ticketData);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Failed to load device.");
      });
    return () => {
      cancelled = true;
    };
  }, [org.id, deviceId]);

  const handleStatusChanged = useCallback(
    (event: DeviceStatusChangedEvent) => {
      if (event.deviceId !== deviceId) return;
      setDevice((current) =>
        current ? { ...current, status: event.status, lastHeartbeatAt: event.lastHeartbeatAt } : current,
      );
    },
    [deviceId],
  );
  useDeviceStatusUpdates(handleStatusChanged);

  async function handleDelete() {
    if (!window.confirm("Delete this device? This cannot be undone.")) {
      return;
    }
    setDeleting(true);
    try {
      await deleteDevice(org.id, deviceId);
      router.push(`/app/${org.slug}/devices`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete device.");
      setDeleting(false);
    }
  }

  if (error) {
    return <p className="text-sm text-destructive">{error}</p>;
  }

  if (!device) {
    return <p className="py-12 text-center text-muted-foreground">Loading…</p>;
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <DeviceStatusBadge status={device.status} />
            <span className="text-sm text-muted-foreground">{CATEGORY_LABELS[device.category]}</span>
          </div>
          <h1 className="text-2xl font-semibold">{device.name}</h1>
        </div>
        {org.role === "owner" ? (
          <div className="flex shrink-0 gap-2">
            <Button
              variant="outline"
              nativeButton={false}
              render={
                <Link href={`/app/${org.slug}/devices/${device.id}/edit`}>
                  <Pencil className="size-4" />
                  Edit
                </Link>
              }
            />
            <Button variant="outline" onClick={handleDelete} disabled={deleting}>
              <Trash2 className="size-4" />
              {deleting ? "Deleting..." : "Delete"}
            </Button>
          </div>
        ) : null}
      </div>

      <Card>
        <CardContent className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <Field label="Hostname" value={device.hostname} />
          <Field label="Operating system" value={device.os} />
          <Field label="IP address" value={device.ipAddress} />
          <Field
            label="Last check-in"
            value={device.lastHeartbeatAt ? new Date(device.lastHeartbeatAt).toLocaleString() : null}
          />
        </CardContent>
      </Card>

      <DeviceMetricsCharts orgId={org.id} deviceId={device.id} />

      {/* Day 13: org-scoped alert_rules CRUD (platform defaults + org
          overrides per metric) for this device. */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Alert rules</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Threshold-based alert rules for this device will be configurable here (Day 13).
          </p>
        </CardContent>
      </Card>

      <Separator />

      <div>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground">Ticket history</h2>
        {tickets && tickets.length > 0 ? (
          <TicketList tickets={tickets} orgSlug={org.slug} />
        ) : (
          <p className="text-sm text-muted-foreground">No tickets for this device yet.</p>
        )}
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={value ? "" : "text-muted-foreground"}>{value ?? "—"}</span>
    </div>
  );
}
