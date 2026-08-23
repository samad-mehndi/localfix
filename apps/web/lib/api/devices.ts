import type { DeviceCategory } from "@localfix/shared";
import { apiFetch } from "./client";
import type { Device, DeviceSummary, MetricSeriesPoint } from "./types";

export function listDevices(orgId: string): Promise<DeviceSummary[]> {
  return apiFetch<DeviceSummary[]>(`/orgs/${orgId}/devices`);
}

export function getDevice(orgId: string, deviceId: string): Promise<Device> {
  return apiFetch<Device>(`/orgs/${orgId}/devices/${deviceId}`);
}

export interface DeviceInput {
  name: string;
  category: DeviceCategory;
  hostname?: string;
  os?: string;
  ipAddress?: string;
}

export function createDevice(orgId: string, input: DeviceInput): Promise<Device> {
  return apiFetch<Device>(`/orgs/${orgId}/devices`, { method: "POST", body: input });
}

// null clears the field server-side; undefined leaves it unchanged.
export interface DeviceUpdateInput {
  name?: string;
  category?: DeviceCategory;
  hostname?: string | null;
  os?: string | null;
  ipAddress?: string | null;
}

export function updateDevice(orgId: string, deviceId: string, input: DeviceUpdateInput): Promise<Device> {
  return apiFetch<Device>(`/orgs/${orgId}/devices/${deviceId}`, { method: "PATCH", body: input });
}

export function deleteDevice(orgId: string, deviceId: string): Promise<void> {
  return apiFetch<void>(`/orgs/${orgId}/devices/${deviceId}`, { method: "DELETE" });
}

// 96-ish 15-minute buckets over a fixed last-24h window, aggregated
// server-side -- see DeviceMetricsService.
export function getDeviceMetricSeries(orgId: string, deviceId: string): Promise<MetricSeriesPoint[]> {
  return apiFetch<MetricSeriesPoint[]>(`/orgs/${orgId}/devices/${deviceId}/metrics/series`);
}
