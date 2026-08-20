import { Injectable } from "@nestjs/common";
import type { Device, DeviceStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { HeartbeatDto } from "./dto/heartbeat.schema";

export interface HeartbeatResult {
  status: DeviceStatus;
  receivedAt: Date;
}

@Injectable()
export class IngestService {
  constructor(private readonly prisma: PrismaService) {}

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

    return { status: updated.status, receivedAt };
  }
}
