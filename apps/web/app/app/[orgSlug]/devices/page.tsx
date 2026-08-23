"use client";

import { DEVICE_CATEGORIES } from "@localfix/shared";
import type { DeviceCategory } from "@localfix/shared";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CATEGORY_ICONS, CATEGORY_LABELS } from "@/components/devices/device-category";
import { DeviceStatusBadge } from "@/components/devices/device-status-badge";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/errors";
import { listDevices } from "@/lib/api/devices";
import type { DeviceSummary } from "@/lib/api/types";
import { useDeviceStatusUpdates } from "@/lib/ws/use-device-status";
import type { DeviceStatusChangedEvent } from "@/lib/ws/types";
import { useCurrentOrg } from "../org-context";

// Grouped by category to match the asset-tree layout from the project
// spec (mockup not present in this repo -- this is my read of "tree
// layout grouped by category" from ROADMAP.md's Day 7 description).
export default function DevicesPage() {
  const org = useCurrentOrg();
  const [devices, setDevices] = useState<DeviceSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listDevices(org.id)
      .then((data) => {
        if (!cancelled) setDevices(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Failed to load devices.");
      });
    return () => {
      cancelled = true;
    };
  }, [org.id]);

  const handleStatusChanged = useCallback((event: DeviceStatusChangedEvent) => {
    setDevices((current) =>
      current?.map((device) => (device.id === event.deviceId ? { ...device, status: event.status } : device)) ?? current,
    );
  }, []);
  useDeviceStatusUpdates(handleStatusChanged);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Devices</h1>
        {org.role === "owner" ? (
          <Button
            nativeButton={false}
            render={
              <Link href={`/app/${org.slug}/devices/new`}>
                <Plus className="size-4" />
                Add device
              </Link>
            }
          />
        ) : null}
      </div>

      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : devices === null ? (
        <p className="py-12 text-center text-muted-foreground">Loading…</p>
      ) : devices.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">No devices yet.</p>
      ) : (
        <DeviceTree devices={devices} orgSlug={org.slug} />
      )}
    </div>
  );
}

function DeviceTree({ devices, orgSlug }: { devices: DeviceSummary[]; orgSlug: string }) {
  return (
    <div className="flex flex-col gap-6">
      {DEVICE_CATEGORIES.map((category) => {
        const inCategory = devices.filter((d) => d.category === category);
        if (inCategory.length === 0) return null;
        return <CategoryGroup key={category} category={category} devices={inCategory} orgSlug={orgSlug} />;
      })}
    </div>
  );
}

function CategoryGroup({
  category,
  devices,
  orgSlug,
}: {
  category: DeviceCategory;
  devices: DeviceSummary[];
  orgSlug: string;
}) {
  const Icon = CATEGORY_ICONS[category];
  return (
    <section>
      <div className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Icon className="size-4" />
        {CATEGORY_LABELS[category]}
        <span className="text-xs">({devices.length})</span>
      </div>
      <div className="flex flex-col divide-y rounded-lg border">
        {devices.map((device) => (
          <Link
            key={device.id}
            href={`/app/${orgSlug}/devices/${device.id}`}
            className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-muted/50"
          >
            <span className="truncate font-medium">{device.name}</span>
            <DeviceStatusBadge status={device.status} />
          </Link>
        ))}
      </div>
    </section>
  );
}
