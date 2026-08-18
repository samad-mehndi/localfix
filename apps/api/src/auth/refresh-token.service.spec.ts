import { createHash } from "node:crypto";
import { UnauthorizedException } from "@nestjs/common";
import type { PrismaService } from "../prisma/prisma.service";
import { RefreshTokenService } from "./refresh-token.service";

function sha256Hex(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

function createPrismaMock() {
  const prisma = {
    refreshToken: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  // Mirrors Prisma's interactive transactions closely enough for these
  // tests: run the callback against the same mock client, and let a thrown
  // error propagate/reject exactly like a real rolled-back transaction would.
  prisma.$transaction.mockImplementation((callback: (tx: typeof prisma) => Promise<unknown>) =>
    callback(prisma),
  );
  return prisma;
}

const FUTURE = new Date(Date.now() + 1000 * 60 * 60 * 24);
const PAST = new Date(Date.now() - 1000);

describe("RefreshTokenService", () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: RefreshTokenService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new RefreshTokenService(prisma as unknown as PrismaService);
  });

  describe("create", () => {
    it("stores only the sha256 hash, never the raw token", async () => {
      prisma.refreshToken.create.mockResolvedValue({ id: "row-1" });

      const result = await service.create("user-1");

      expect(result.userId).toBe("user-1");
      expect(result.raw).toHaveLength(43); // base64url(32 random bytes), no padding

      const call = prisma.refreshToken.create.mock.calls[0][0];
      expect(call.data.userId).toBe("user-1");
      expect(call.data.tokenHash).toBe(sha256Hex(result.raw));
      expect(call.data.tokenHash).not.toBe(result.raw);
    });
  });

  describe("rotate", () => {
    it("rejects an unknown token without touching the transaction", async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(null);

      await expect(service.rotate("nonexistent")).rejects.toThrow(UnauthorizedException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("rejects an expired but unrevoked token without rotating it", async () => {
      const raw = "raw-expired";
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: "a",
        userId: "u1",
        tokenHash: sha256Hex(raw),
        revokedAt: null,
        expiresAt: PAST,
        replacedBy: null,
      });

      await expect(service.rotate(raw)).rejects.toThrow(UnauthorizedException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("on a valid token, atomically revokes the old row and creates a new one", async () => {
      const raw = "raw-valid";
      const current = {
        id: "a",
        userId: "u1",
        tokenHash: sha256Hex(raw),
        revokedAt: null,
        expiresAt: FUTURE,
        replacedBy: null,
      };
      prisma.refreshToken.findUnique.mockResolvedValue(current);
      prisma.refreshToken.create.mockResolvedValue({ id: "b" });
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.rotate(raw);

      expect(result.userId).toBe("u1");
      expect(result.raw).not.toBe(raw);

      expect(prisma.refreshToken.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ userId: "u1", tokenHash: sha256Hex(result.raw) }),
      });
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { id: "a", revokedAt: null },
        data: { revokedAt: expect.any(Date), replacedBy: "b" },
      });
    });

    it("reuse of an already-revoked token nukes the whole chain (§5)", async () => {
      const raw = "raw-a-reused";
      const hashA = sha256Hex(raw);
      // Chain: A (revoked, -> B) -> B (currently live)
      const nodeA = { id: "a", userId: "u1", tokenHash: hashA, revokedAt: new Date(0), expiresAt: FUTURE, replacedBy: "b" };
      const nodeB = { id: "b", revokedAt: null, replacedBy: null };

      prisma.refreshToken.findUnique.mockImplementation(({ where }: { where: { tokenHash?: string; id?: string } }) => {
        if (where.tokenHash) return where.tokenHash === hashA ? nodeA : null;
        if (where.id === "a") return nodeA;
        if (where.id === "b") return nodeB;
        return null;
      });

      await expect(service.rotate(raw)).rejects.toThrow(UnauthorizedException);

      // B was live and gets revoked -- it's the theft signal's whole point.
      expect(prisma.refreshToken.update).toHaveBeenCalledWith({
        where: { id: "b" },
        data: { revokedAt: expect.any(Date) },
      });
      // A was already revoked; revokeChainFrom must not touch it again.
      expect(prisma.refreshToken.update).not.toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "a" } }),
      );
      // No rotation was attempted -- reuse short-circuits before the transaction.
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("treats a lost compare-and-swap race as reuse and revokes whatever won", async () => {
      const raw = "raw-race";
      const hashA = sha256Hex(raw);
      // What rotate() reads at the start of the request:
      const initial = { id: "a", userId: "u1", tokenHash: hashA, revokedAt: null, expiresAt: FUTURE, replacedBy: null };
      // What's actually in the DB by the time our CAS runs -- a concurrent
      // request already won and rotated A -> C:
      const postRace = { id: "a", revokedAt: new Date(), replacedBy: "c" };
      const nodeC = { id: "c", revokedAt: null, replacedBy: null };

      prisma.refreshToken.findUnique.mockImplementation(({ where }: { where: { tokenHash?: string; id?: string } }) => {
        if (where.tokenHash) return initial;
        if (where.id === "a") return postRace;
        if (where.id === "c") return nodeC;
        return null;
      });
      prisma.refreshToken.create.mockResolvedValue({ id: "orphan" });
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 0 }); // lost the race

      await expect(service.rotate(raw)).rejects.toThrow(UnauthorizedException);

      // The winner's token (C) gets revoked too -- we can't tell the racing
      // request apart from an attacker, so we fail closed for both.
      expect(prisma.refreshToken.update).toHaveBeenCalledWith({
        where: { id: "c" },
        data: { revokedAt: expect.any(Date) },
      });
    });
  });

  describe("revoke", () => {
    it("revokes a live token", async () => {
      const raw = "raw-logout";
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: "a",
        revokedAt: null,
        expiresAt: FUTURE,
      });

      await service.revoke(raw);

      expect(prisma.refreshToken.update).toHaveBeenCalledWith({
        where: { id: "a" },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it("is a no-op for an unknown token", async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(null);

      await service.revoke("nonexistent");

      expect(prisma.refreshToken.update).not.toHaveBeenCalled();
    });

    it("is a no-op for an already-revoked token", async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: "a",
        revokedAt: new Date(0),
        expiresAt: FUTURE,
      });

      await service.revoke("raw-already-revoked");

      expect(prisma.refreshToken.update).not.toHaveBeenCalled();
    });
  });
});
