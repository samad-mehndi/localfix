import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import type { DeviceStatus } from "@prisma/client";
import type { Job } from "bullmq";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeGateway } from "../ws/realtime.gateway";
import { IS_TEST_ENV, OFFLINE_THRESHOLD_S, QUEUE_OFFLINE_CHECK } from "./jobs.constants";

interface StaleDeviceRow {
  id: string;
  organization_id: string;
  previous_status: DeviceStatus;
  last_heartbeat_at: Date;
}

@Processor(QUEUE_OFFLINE_CHECK, { autorun: !IS_TEST_ENV })
export class OfflineCheckProcessor extends WorkerHost {
  private readonly logger = new Logger(OfflineCheckProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {
    super();
  }

  async process(_job: Job): Promise<void> {
    const threshold = new Date(Date.now() - OFFLINE_THRESHOLD_S * 1000);

    // Select-then-update in one statement (FOR UPDATE row-locks the
    // candidates before the UPDATE joins against them) so a heartbeat
    // landing between "find stale devices" and "flip them offline" can't
    // race this job into overwriting a device that just came back --
    // without the lock, a plain SELECT then UPDATE...WHERE id IN (...)
    // would trust a snapshot that's already stale by the time it writes.
    //
    // Idempotent by construction: the WHERE clause re-evaluates against
    // current state, so running this twice (overlapping ticks, a retried
    // job) finds zero stale rows the second time and is a no-op -- no
    // duplicate updates, no duplicate WS events. status <> 'unmonitored'
    // also matches idx_devices_heartbeat's partial index.
    const rows = await this.prisma.$queryRaw<StaleDeviceRow[]>`
      WITH stale AS (
        SELECT id, organization_id, status AS previous_status, last_heartbeat_at
        FROM devices
        WHERE status NOT IN ('unmonitored', 'offline')
          AND last_heartbeat_at < ${threshold}
        FOR UPDATE
      )
      UPDATE devices d
      SET status = 'offline'
      FROM stale s
      WHERE d.id = s.id
      RETURNING d.id, s.organization_id, s.previous_status, s.last_heartbeat_at
    `;

    if (rows.length === 0) {
      return;
    }

    for (const row of rows) {
      this.realtime.emitDeviceStatusChanged(row.organization_id, {
        deviceId: row.id,
        status: "offline",
        previousStatus: row.previous_status,
        lastHeartbeatAt: row.last_heartbeat_at.toISOString(),
      });
    }

    this.logger.log(`marked ${rows.length} device(s) offline`);
  }
}
