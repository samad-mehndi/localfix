import type { Metric } from "@prisma/client";
import type { MetricName } from "@localfix/shared";

export function metricValue(row: Pick<Metric, "cpuPct" | "memPct" | "diskPct" | "latencyMs">, metric: MetricName): number | null {
  switch (metric) {
    case "cpu_pct":
      return row.cpuPct;
    case "mem_pct":
      return row.memPct;
    case "disk_pct":
      return row.diskPct;
    case "latency_ms":
      return row.latencyMs;
  }
}

export interface TimedReading {
  collectedAt: Date;
  value: number | null;
}

// "Must hold this long before firing" (alert_rules.sustained_s): walk
// backward from the most recent reading and find how long the trailing
// run of >= threshold readings has lasted. A single breaching reading
// with no history yet has a duration of 0 -- correctly not "sustained"
// for any rule with sustainedS > 0, but sufficient for sustainedS == 0
// (fire on the first breach). Any reading below threshold, or missing
// (null), ends the run.
export function trailingBreachDurationS(readings: TimedReading[], threshold: number): number {
  let runStart: Date | null = null;
  for (let i = readings.length - 1; i >= 0; i--) {
    const reading = readings[i];
    if (reading.value === null || reading.value < threshold) {
      break;
    }
    runStart = reading.collectedAt;
  }
  if (runStart === null) {
    return 0;
  }
  const latest = readings[readings.length - 1].collectedAt;
  return (latest.getTime() - runStart.getTime()) / 1000;
}
