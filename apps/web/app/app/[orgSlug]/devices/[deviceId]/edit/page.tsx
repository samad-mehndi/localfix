"use client";

import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { DeviceForm, type DeviceFormValues } from "@/components/devices/device-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError } from "@/lib/api/errors";
import { getDevice, updateDevice } from "@/lib/api/devices";
import type { Device } from "@/lib/api/types";
import { useCurrentOrg } from "../../../org-context";

export default function EditDevicePage({ params }: { params: Promise<{ deviceId: string }> }) {
  const { deviceId } = use(params);
  const router = useRouter();
  const org = useCurrentOrg();

  const [device, setDevice] = useState<Device | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getDevice(org.id, deviceId)
      .then((data) => {
        if (!cancelled) setDevice(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Failed to load device.");
      });
    return () => {
      cancelled = true;
    };
  }, [org.id, deviceId]);

  async function handleSubmit(values: DeviceFormValues) {
    await updateDevice(org.id, deviceId, {
      name: values.name,
      category: values.category,
      hostname: values.hostname.trim() || null,
      os: values.os.trim() || null,
      ipAddress: values.ipAddress.trim() || null,
    });
    router.push(`/app/${org.slug}/devices/${deviceId}`);
  }

  if (error) {
    return <p className="text-sm text-destructive">{error}</p>;
  }

  if (!device) {
    return <p className="py-12 text-center text-muted-foreground">Loading…</p>;
  }

  return (
    <div className="mx-auto max-w-xl">
      <Card>
        <CardHeader>
          <CardTitle>Edit {device.name}</CardTitle>
        </CardHeader>
        <CardContent>
          <DeviceForm
            initialValues={{
              name: device.name,
              category: device.category,
              hostname: device.hostname ?? "",
              os: device.os ?? "",
              ipAddress: device.ipAddress ?? "",
            }}
            submitLabel="Save changes"
            onSubmit={handleSubmit}
            onCancel={() => router.back()}
          />
        </CardContent>
      </Card>
    </div>
  );
}
