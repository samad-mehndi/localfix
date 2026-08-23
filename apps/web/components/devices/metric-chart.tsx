"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MetricSeriesPoint } from "@/lib/api/types";

// Fixed categorical order (dataviz skill's reference palette, light-mode
// slots 1/2/3 -- the app has no dark-mode toggle wired up yet, so only
// light values are needed). Never cycled/reassigned: CPU is always blue,
// memory always orange, disk always aqua.
const METRIC_COLOR = {
  cpuPct: "#2a78d6",
  memPct: "#eb6834",
  diskPct: "#1baf7a",
} as const;

// A bare time ("3:45 AM") is ambiguous on a chart spanning exactly 24h --
// interval="preserveStartEnd" always keeps the first and last ticks, and
// those two are ~24h apart, so without a date they'd render as the
// identical-looking label twice. A short weekday disambiguates without
// the clutter of a full date on every tick.
function formatTick(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
}

function formatPercent(value: number | null | undefined): string {
  return value === null || value === undefined ? "no data" : `${value.toFixed(1)}%`;
}

interface TooltipPayloadEntry {
  value: number | null;
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
}) {
  if (!active || !payload?.length || !label) {
    return null;
  }
  return (
    <div className="rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md">
      <div className="text-muted-foreground">{new Date(label).toLocaleString()}</div>
      <div className="font-medium text-popover-foreground">{formatPercent(payload[0].value)}</div>
    </div>
  );
}

export function MetricChart({
  title,
  data,
  dataKey,
}: {
  title: string;
  data: MetricSeriesPoint[];
  dataKey: "cpuPct" | "memPct" | "diskPct";
}) {
  const color = METRIC_COLOR[dataKey];
  const gradientId = `metric-chart-gradient-${dataKey}`;

  return (
    <div className="flex flex-col gap-2">
      {/* Single series -- the title is the identity channel, no legend
          box needed (marks-and-anatomy.md). */}
      <span className="text-xs font-medium text-muted-foreground">{title}</span>
      <div className="h-40 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                {/* ~10% opacity wash, never a saturated fill */}
                <stop offset="5%" stopColor={color} stopOpacity={0.1} />
                <stop offset="95%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="0" stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="bucketStart"
              tickFormatter={formatTick}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              axisLine={{ stroke: "var(--border)" }}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={48}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 50, 100]}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              axisLine={false}
              tickLine={false}
              width={32}
            />
            <Tooltip content={<ChartTooltip />} />
            <Area
              type="monotone"
              dataKey={dataKey}
              stroke={color}
              strokeWidth={2}
              fill={`url(#${gradientId})`}
              connectNulls={false}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--background)" }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
