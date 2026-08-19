"use client";

import { useRouter } from "next/navigation";
import { DeviceForm, type DeviceFormValues } from "@/components/devices/device-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createDevice } from "@/lib/api/devices";
import { useCurrentOrg } from "../../org-context";

export default function NewDevicePage() {
  const router = useRouter();
  const org = useCurrentOrg();

  async function handleSubmit(values: DeviceFormValues) {
    const device = await createDevice(org.id, {
      name: values.name,
      category: values.category,
      hostname: values.hostname.trim() || undefined,
      os: values.os.trim() || undefined,
      ipAddress: values.ipAddress.trim() || undefined,
    });
    router.push(`/app/${org.slug}/devices/${device.id}`);
  }

  return (
    <div className="mx-auto max-w-xl">
      <Card>
        <CardHeader>
          <CardTitle>Add a device</CardTitle>
        </CardHeader>
        <CardContent>
          <DeviceForm submitLabel="Add device" onSubmit={handleSubmit} onCancel={() => router.back()} />
        </CardContent>
      </Card>
    </div>
  );
}
