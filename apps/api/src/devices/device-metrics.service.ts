import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface MetricSeriesPoint {
  bucketStart: Date;
  cpuPct: number | null;
  memPct: number | null;
  diskPct: number | null;
}

interface MetricSeriesRow {
  bucket_start: Date;
  cpu_pct: number | null;
  mem_pct: number | null;
  disk_pct: number | null;
}

// 15-minute buckets over a fixed 24h window -> 96 points, never
// thousands of raw rows (heartbeats every 30s would otherwise be ~2880
// points/device/day) reaching the browser. Bucket width is a literal in
// the SQL below, not a parameter -- there's no requirement (yet) for a
// caller-chosen range/resolution, and generate_series's step needs a
// real `interval` literal either way.
@Injectable()
export class DeviceMetricsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSeries(orgId: string, deviceId: string): Promise<MetricSeriesPoint[]> {
    await this.findOrgDeviceOrThrow(orgId, deviceId);

    // generate_series produces every 15-minute slot in the window up
    // front, then LEFT JOINs actual readings into each -- a device that
    // was offline for part of the day gets real gaps (null cpu/mem/disk)
    // instead of the chart silently interpolating across missing data,
    // which a plain GROUP BY over `metrics` alone would do (it can only
    // emit rows for buckets that HAVE at least one reading).
    const rows = await this.prisma.$queryRaw<MetricSeriesRow[]>`
      WITH buckets AS (
        SELECT generate_series(
          to_timestamp(floor(extract(epoch FROM now() - interval '24 hours') / 900) * 900),
          to_timestamp(floor(extract(epoch FROM now()) / 900) * 900),
          interval '15 minutes'
        ) AS bucket_start
      )
      SELECT
        b.bucket_start,
        avg(m.cpu_pct) AS cpu_pct,
        avg(m.mem_pct) AS mem_pct,
        avg(m.disk_pct) AS disk_pct
      FROM buckets b
      LEFT JOIN metrics m
        ON m.device_id = ${deviceId}::uuid
        AND m.collected_at >= b.bucket_start
        AND m.collected_at < b.bucket_start + interval '15 minutes'
      GROUP BY b.bucket_start
      ORDER BY b.bucket_start ASC
    `;

    return rows.map((row) => ({
      bucketStart: row.bucket_start,
      cpuPct: row.cpu_pct === null ? null : Number(row.cpu_pct),
      memPct: row.mem_pct === null ? null : Number(row.mem_pct),
      diskPct: row.disk_pct === null ? null : Number(row.disk_pct),
    }));
  }

  private async findOrgDeviceOrThrow(orgId: string, deviceId: string): Promise<void> {
    const device = await this.prisma.device.findUnique({ where: { id: deviceId } });
    if (!device || device.organizationId !== orgId) {
      throw new NotFoundException("Device not found");
    }
  }
}
