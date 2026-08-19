import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import type { CookieOptions, Request, Response } from "express";
import { ENV } from "../config/env.constants";
import type { Env } from "../config/env.schema";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { RateLimit } from "../common/rate-limit/rate-limit.decorator";
import { RateLimitGuard } from "../common/rate-limit/rate-limit.guard";
import { AuthService } from "./auth.service";
import { REFRESH_COOKIE_NAME, REFRESH_COOKIE_PATH, REFRESH_TOKEN_TTL_DAYS } from "./auth.constants";
import type { MyOrganization, PublicUser } from "./auth.types";
import { CurrentUser } from "./current-user.decorator";
import { loginSchema, type LoginDto } from "./dto/login.schema";
import { registerSchema, type RegisterDto } from "./dto/register.schema";
import { JwtGuard } from "./jwt.guard";
import type { AuthenticatedUser } from "../common/types/authenticated-user";

interface AccessTokenResponse {
  accessToken: string;
  user: PublicUser;
}

@Controller("auth")
@UseGuards(RateLimitGuard)
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Post("register")
  @HttpCode(HttpStatus.CREATED)
  @RateLimit({ name: "auth-register-ip", limit: 5, windowSeconds: 600, keyBy: "ip" })
  async register(@Body(new ZodValidationPipe(registerSchema)) body: RegisterDto): Promise<PublicUser> {
    return this.authService.register(body);
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @RateLimit(
    { name: "auth-login-ip", limit: 10, windowSeconds: 60, keyBy: "ip" },
    { name: "auth-login-identity", limit: 5, windowSeconds: 60, keyBy: "ip+email" },
  )
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenResponse> {
    const session = await this.authService.login(body);
    this.setRefreshCookie(res, session.refreshToken);
    return { accessToken: session.accessToken, user: session.user };
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @RateLimit({ name: "auth-refresh-ip", limit: 30, windowSeconds: 60, keyBy: "ip" })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenResponse> {
    const rawToken = this.readRefreshCookie(req);
    const session = await this.authService.refresh(rawToken);
    this.setRefreshCookie(res, session.refreshToken);
    return { accessToken: session.accessToken, user: session.user };
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit({ name: "auth-logout-ip", limit: 20, windowSeconds: 60, keyBy: "ip" })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (typeof rawToken === "string" && rawToken.length > 0) {
      await this.authService.logout(rawToken);
    }
    res.clearCookie(REFRESH_COOKIE_NAME, { path: REFRESH_COOKIE_PATH });
  }

  @Get("me")
  @UseGuards(JwtGuard)
  @RateLimit({ name: "auth-me-ip", limit: 60, windowSeconds: 60, keyBy: "ip" })
  async me(@CurrentUser() user: AuthenticatedUser): Promise<PublicUser> {
    return this.authService.me(user.userId);
  }

  // What the web app's org switcher and /app/:orgSlug resolution are
  // built from -- see MyOrganization.
  @Get("me/organizations")
  @UseGuards(JwtGuard)
  @RateLimit({ name: "auth-me-ip", limit: 60, windowSeconds: 60, keyBy: "ip" })
  async myOrganizations(@CurrentUser() user: AuthenticatedUser): Promise<MyOrganization[]> {
    return this.authService.myOrganizations(user.userId);
  }

  private readRefreshCookie(req: Request): string {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (typeof rawToken !== "string" || rawToken.length === 0) {
      throw new UnauthorizedException("Missing refresh token");
    }
    return rawToken;
  }

  private setRefreshCookie(res: Response, rawToken: string): void {
    res.cookie(REFRESH_COOKIE_NAME, rawToken, this.refreshCookieOptions());
  }

  private refreshCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.env.NODE_ENV === "production",
      sameSite: "lax",
      path: REFRESH_COOKIE_PATH,
      maxAge: REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    };
  }
}
