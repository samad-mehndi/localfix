import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Device, DeviceStatus } from "@prisma/client";
import type { Queue } from "bullmq";
import type { EvaluateAlertsJobData } from "../jobs/evaluate-alerts.types";
import { QUEUE_EVALUATE_ALERTS } from "../jobs/jobs.constants";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeGateway } from "../ws/realtime.gateway";
import type { HeartbeatDto } from "./dto/heartbeat.schema";

export interface HeartbeatResult {
  status: DeviceStatus;
  receivedAt: Date;
}

@Injectable()
export class IngestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    @InjectQueue(QUEUE_EVALUATE_ALERTS) private readonly evaluateAlerts: Queue<EvaluateAlertsJobData>,
  ) {}

  async handleHeartbeat(device: Device, dto: HeartbeatDto): Promise<HeartbeatResult> {
    const receivedAt = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.metric.create({
        data: {
          deviceId: device.id,
          cpuPct: dto.cpuPct,
          memPct: dto.memPct,
          diskPct: dto.diskPct,
          latencyMs: dto.latencyMs,
          uptimeS: dto.uptimeS === undefined ? undefined : BigInt(dto.uptimeS),
          collectedAt: new Date(dto.collectedAt),
          receivedAt,
        },
      });

      // Any successfully authenticated heartbeat means "alive right now."
      // Threshold-based warning severity is alert evaluation's job
      // (Day 13/14), not ingest's.
      return tx.device.update({
        where: { id: device.id },
        data: {
          status: "online",
          // last_heartbeat_at is the SERVER clock, not the agent's
          // self-reported collectedAt -- offline detection (Day 12)
          // compares this against now() on the server, so it has to be
          // in server-time terms regardless of agent clock drift.
          lastHeartbeatAt: receivedAt,
          ...(dto.os === undefined ? {} : { os: dto.os }),
          ...(dto.agentVersion === undefined ? {} : { agentVersion: dto.agentVersion }),
        },
      });
    });

    // Publish only on an actual transition, not every heartbeat -- a
    // device that's already online has nothing new to tell subscribers.
    if (updated.status !== device.status) {
      this.realtime.emitDeviceStatusChanged(device.organizationId, {
        deviceId: device.id,
        status: updated.status,
        previousStatus: device.status,
        lastHeartbeatAt: receivedAt.toISOString(),
      });
    }

    // jobId = deviceId (ARCHITECTURE.md §3.2/§6): a burst of heartbeats
    // for the same device -- retries, a flaky agent double-sending --
    // collapses to a single queued evaluation instead of one per
    // heartbeat. Safe to call unconditionally, not just on a status
    // transition: alert evaluation needs to run on every heartbeat.
    await this.evaluateAlerts.add(
      "evaluate",
      { deviceId: device.id, organizationId: device.organizationId },
      { jobId: device.id },
    );

    return { status: updated.status, receivedAt };
  }
}
