import { randomBytes, createHash } from "node:crypto";
import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { REFRESH_TOKEN_TTL_DAYS } from "./auth.constants";

export interface RotatedRefreshToken {
  raw: string;
  userId: string;
}

// Thrown internally when the compare-and-swap in rotate() loses a race --
// i.e. another request rotated this exact token first. Never escapes this
// file; rotate() converts it into the same reuse-detection response a
// legitimate stolen-token replay would get, since from the outside the two
// cases are indistinguishable.
class ConcurrentRotationError extends Error {}

@Injectable()
export class RefreshTokenService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string): Promise<RotatedRefreshToken> {
    const raw = this.generateOpaqueToken();
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: this.hash(raw),
        expiresAt: this.expiryDate(),
      },
    });
    return { raw, userId };
  }

  // Verifies the presented token, then atomically revokes it and mints its
  // replacement. Throws UnauthorizedException for every failure path
  // (unknown, expired, or reused token) -- callers don't need to
  // distinguish them, and the response to the client is the same 401
  // either way.
  async rotate(rawToken: string): Promise<RotatedRefreshToken> {
    const tokenHash = this.hash(rawToken);
    const current = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });

    if (!current) {
      throw new UnauthorizedException("Invalid refresh token");
    }

    if (current.revokedAt) {
      // The token was already used once. Someone is replaying a stolen (or
      // otherwise revoked) token -- ARCHITECTURE.md §5: "reuse of a revoked
      // token nukes the whole chain." We can't tell attacker from victim at
      // this point, so whatever is currently live in this lineage gets
      // revoked too, forcing a fresh login.
      await this.revokeChainFrom(current.id);
      throw new UnauthorizedException("Refresh token reuse detected");
    }

    if (current.expiresAt <= new Date()) {
      throw new UnauthorizedException("Refresh token expired");
    }

    const raw = this.generateOpaqueToken();
    const tokenHashNext = this.hash(raw);

    try {
      await this.prisma.$transaction(async (tx) => {
        const created = await tx.refreshToken.create({
          data: {
            userId: current.userId,
            tokenHash: tokenHashNext,
            expiresAt: this.expiryDate(),
          },
        });

        // Compare-and-swap: only succeeds if this row is still exactly as
        // we read it. If another request rotated it first, `count` is 0
        // and the whole transaction (including the insert above) rolls
        // back -- no orphaned child token is left behind.
        const { count } = await tx.refreshToken.updateMany({
          where: { id: current.id, revokedAt: null },
          data: { revokedAt: new Date(), replacedBy: created.id },
        });

        if (count === 0) {
          throw new ConcurrentRotationError();
        }
      });
    } catch (error) {
      if (error instanceof ConcurrentRotationError) {
        await this.revokeChainFrom(current.id);
        throw new UnauthorizedException("Refresh token reuse detected");
      }
      throw error;
    }

    return { raw, userId: current.userId };
  }

  // Idempotent: revoking an already-revoked or unknown token is a no-op,
  // since the caller's intent (log out) is already satisfied either way.
  async revoke(rawToken: string): Promise<void> {
    const tokenHash = this.hash(rawToken);
    const current = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!current || current.revokedAt) {
      return;
    }
    await this.prisma.refreshToken.update({
      where: { id: current.id },
      data: { revokedAt: new Date() },
    });
  }

  private async revokeChainFrom(tokenId: string): Promise<void> {
    const now = new Date();
    const visited = new Set<string>();
    let cursor: string | null = tokenId;

    while (cursor && !visited.has(cursor)) {
      visited.add(cursor);
      const node: { id: string; revokedAt: Date | null; replacedBy: string | null } | null =
        await this.prisma.refreshToken.findUnique({
          where: { id: cursor },
          select: { id: true, revokedAt: true, replacedBy: true },
        });
      if (!node) {
        break;
      }
      if (!node.revokedAt) {
        await this.prisma.refreshToken.update({ where: { id: node.id }, data: { revokedAt: now } });
      }
      cursor = node.replacedBy;
    }
  }

  private generateOpaqueToken(): string {
    return randomBytes(32).toString("base64url");
  }

  private hash(raw: string): string {
    return createHash("sha256").update(raw).digest("hex");
  }

  private expiryDate(): Date {
    return new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  }
}
