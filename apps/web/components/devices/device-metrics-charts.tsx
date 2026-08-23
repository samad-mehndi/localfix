"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDeviceMetricSeries } from "@/lib/api/devices";
import { ApiError } from "@/lib/api/errors";
import type { MetricSeriesPoint } from "@/lib/api/types";
import { MetricChart } from "./metric-chart";

export function DeviceMetricsCharts({ orgId, deviceId }: { orgId: string; deviceId: string }) {
  const [series, setSeries] = useState<MetricSeriesPoint[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSeries(null);
    setError(null);
    getDeviceMetricSeries(orgId, deviceId)
      .then((data) => {
        if (!cancelled) setSeries(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Failed to load metrics.");
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, deviceId]);

  const hasAnyData = series?.some((point) => point.cpuPct !== null) ?? false;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Metrics (last 24h)</CardTitle>
      </CardHeader>
      <CardContent>
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : series === null ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !hasAnyData ? (
          <p className="text-sm text-muted-foreground">
            No metrics reported yet. Once the monitoring agent is sending heartbeats, charts appear here.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            <MetricChart title="CPU" data={series} dataKey="cpuPct" />
            <MetricChart title="Memory" data={series} dataKey="memPct" />
            <MetricChart title="Disk" data={series} dataKey="diskPct" />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
