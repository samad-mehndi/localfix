import * as argon2 from "argon2";
import { ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { ACCESS_TOKEN_TTL } from "./auth.constants";
import type { AccessTokenPayload, MyOrganization, PublicUser } from "./auth.types";
import { toPublicUser } from "./auth.types";
import type { LoginDto } from "./dto/login.schema";
import type { RegisterDto } from "./dto/register.schema";
import { RefreshTokenService } from "./refresh-token.service";

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}

// Generic on purpose -- an attacker probing which emails exist shouldn't
// get a different error for "no such user" vs. "wrong password."
const INVALID_CREDENTIALS = "Invalid email or password";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<PublicUser> {
    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });

    try {
      // Self-serve registration only ever creates a plain business user.
      // Platform admin/technician accounts are not publicly self-served.
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
          passwordHash,
          fullName: dto.fullName,
          platformRole: null,
        },
      });
      return toPublicUser(user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("An account with this email already exists");
      }
      throw error;
    }
  }

  async login(dto: LoginDto): Promise<AuthSession> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const refreshToken = await this.refreshTokens.create(user.id);
    const accessToken = await this.signAccessToken(user.id, user.platformRole);

    return { accessToken, refreshToken: refreshToken.raw, user: toPublicUser(user) };
  }

  async refresh(rawRefreshToken: string): Promise<AuthSession> {
    const rotated = await this.refreshTokens.rotate(rawRefreshToken);

    const user = await this.prisma.user.findUnique({ where: { id: rotated.userId } });
    if (!user) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const accessToken = await this.signAccessToken(user.id, user.platformRole);

    return { accessToken, refreshToken: rotated.raw, user: toPublicUser(user) };
  }

  async logout(rawRefreshToken: string): Promise<void> {
    await this.refreshTokens.revoke(rawRefreshToken);
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException();
    }
    return toPublicUser(user);
  }

  async myOrganizations(userId: string): Promise<MyOrganization[]> {
    const memberships = await this.prisma.orgMembership.findMany({
      where: { userId },
      include: { organization: true },
      orderBy: { createdAt: "asc" },
    });
    return memberships.map((membership) => ({
      id: membership.organization.id,
      name: membership.organization.name,
      slug: membership.organization.slug,
      role: membership.role,
    }));
  }

  private signAccessToken(userId: string, platformRole: AccessTokenPayload["platformRole"]): Promise<string> {
    const payload: AccessTokenPayload = { sub: userId, platformRole };
    return this.jwt.signAsync(payload, { expiresIn: ACCESS_TOKEN_TTL });
  }
}
