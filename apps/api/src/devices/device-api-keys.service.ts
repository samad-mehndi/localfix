import { randomBytes, createHash } from "node:crypto";
import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface IssuedDeviceApiKey {
  id: string;
  prefix: string;
  key: string; // shown once -- never persisted or returned again
  createdAt: Date;
}

@Injectable()
export class DeviceApiKeysService {
  constructor(private readonly prisma: PrismaService) {}

  // Serves as both "issue" and "rotate": the partial unique index (one
  // live key per device) means issuing while a key is already live is
  // only possible by revoking the old one first, so there's no separate
  // rotate code path -- calling this once is issue, calling it again is
  // rotate.
  async issue(orgId: string, deviceId: string): Promise<IssuedDeviceApiKey> {
    await this.findOrgDeviceOrThrow(orgId, deviceId);

    const raw = randomBytes(32).toString("base64url");
    const key = `lfx_${raw}`;
    const prefix = raw.slice(0, 8);
    const keyHash = this.hash(key);

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.deviceApiKey.updateMany({
        where: { deviceId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return tx.deviceApiKey.create({
        data: { deviceId, keyPrefix: prefix, keyHash },
      });
    });

    return { id: created.id, prefix: created.keyPrefix, key, createdAt: created.createdAt };
  }

  // Idempotent, like RefreshTokenService.revoke: revoking when nothing is
  // live is a no-op, since the caller's intent is already satisfied.
  async revoke(orgId: string, deviceId: string): Promise<void> {
    await this.findOrgDeviceOrThrow(orgId, deviceId);
    await this.prisma.deviceApiKey.updateMany({
      where: { deviceId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async findOrgDeviceOrThrow(orgId: string, deviceId: string): Promise<void> {
    const device = await this.prisma.device.findUnique({ where: { id: deviceId } });
    if (!device || device.organizationId !== orgId) {
      throw new NotFoundException("Device not found");
    }
  }

  private hash(raw: string): string {
    return createHash("sha256").update(raw).digest("hex");
  }
}
