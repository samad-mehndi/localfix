"use client";

import { DEVICE_CATEGORIES } from "@localfix/shared";
import type { DeviceCategory } from "@localfix/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError } from "@/lib/api/errors";
import { CATEGORY_LABELS } from "./device-category";

export interface DeviceFormValues {
  name: string;
  category: DeviceCategory;
  hostname: string;
  os: string;
  ipAddress: string;
}

export function DeviceForm({
  initialValues,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initialValues?: Partial<DeviceFormValues>;
  submitLabel: string;
  onSubmit: (values: DeviceFormValues) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initialValues?.name ?? "");
  const [category, setCategory] = useState<DeviceCategory>(initialValues?.category ?? "other");
  const [hostname, setHostname] = useState(initialValues?.hostname ?? "");
  const [os, setOs] = useState(initialValues?.os ?? "");
  const [ipAddress, setIpAddress] = useState(initialValues?.ipAddress ?? "");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({ name, category, hostname, os, ipAddress });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="name">Name</Label>
        <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Category</Label>
        <Select value={category} onValueChange={(value) => setCategory(value as DeviceCategory)}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DEVICE_CATEGORIES.map((value) => (
              <SelectItem key={value} value={value}>
                {CATEGORY_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="hostname">Hostname</Label>
        <Input id="hostname" value={hostname} onChange={(e) => setHostname(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="os">Operating system</Label>
        <Input id="os" value={os} onChange={(e) => setOs(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ipAddress">IP address</Label>
        <Input id="ipAddress" placeholder="192.168.1.10" value={ipAddress} onChange={(e) => setIpAddress(e.target.value)} />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
