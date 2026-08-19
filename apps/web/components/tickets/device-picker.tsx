"use client";

import { useEffect, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { listDevices } from "@/lib/api/devices";
import type { DeviceSummary } from "@/lib/api/types";

const NONE = "none";

export function DevicePicker({
  orgId,
  value,
  onChange,
}: {
  orgId: string;
  value: string | undefined;
  onChange: (deviceId: string | undefined) => void;
}) {
  const [devices, setDevices] = useState<DeviceSummary[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setDevices(null);
    setFailed(false);
    listDevices(orgId)
      .then((data) => {
        if (!cancelled) setDevices(data);
      })
      .catch(() => {
        // A device picker that never loads shouldn't block reporting an
        // issue -- fail open to "no devices" rather than leaving the
        // Select stuck disabled forever.
        if (!cancelled) {
          setDevices([]);
          setFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [orgId]);

  return (
    <Select
      value={value ?? NONE}
      onValueChange={(next) => onChange(next === NONE ? undefined : String(next))}
      disabled={devices === null}
    >
      <SelectTrigger className="w-full">
        <SelectValue placeholder={devices === null ? "Loading devices…" : failed ? "Couldn't load devices" : "No device"} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>No device</SelectItem>
        {(devices ?? []).map((device) => (
          <SelectItem key={device.id} value={device.id}>
            {device.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
