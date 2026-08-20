import { createHash, timingSafeEqual } from "node:crypto";
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { PrismaService } from "../../prisma/prisma.service";

const KEY_PREFIX_MARKER = "lfx_";

// Authenticates /ingest/* by device API key -- NOT JwtGuard, NOT
// OrgGuard. See ARCHITECTURE.md §5: device keys are a completely
// separate credential type from user auth.
@Injectable()
export class DeviceApiKeyGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const presented = this.extractBearerToken(request);

    if (!presented || !presented.startsWith(KEY_PREFIX_MARKER)) {
      throw new UnauthorizedException("Missing or malformed device API key");
    }

    // key_prefix is an index hint, not a unique identifier (idx_api_keys_prefix
    // is a plain index) -- it can return more than one candidate on a rare
    // cross-device collision. The hash comparison below is the actual auth.
    const randomPart = presented.slice(KEY_PREFIX_MARKER.length);
    const keyPrefix = randomPart.slice(0, 8);
    const presentedHash = this.hash(presented);

    const candidates = await this.prisma.deviceApiKey.findMany({
      where: { keyPrefix, revokedAt: null },
    });
    const match = candidates.find((candidate) => this.hashesEqual(candidate.keyHash, presentedHash));

    if (!match) {
      throw new UnauthorizedException("Invalid device API key");
    }

    const device = await this.prisma.device.findUnique({ where: { id: match.deviceId } });
    if (!device) {
      throw new UnauthorizedException("Invalid device API key");
    }

    request.device = device;
    return true;
  }

  private extractBearerToken(request: Request): string | undefined {
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      return undefined;
    }
    return header.slice("Bearer ".length).trim() || undefined;
  }

  private hash(raw: string): string {
    return createHash("sha256").update(raw).digest("hex");
  }

  private hashesEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
  }
}
