import { CanActivate, ExecutionContext, HttpException, HttpStatus, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import type { Redis } from "ioredis";
import { REDIS_CLIENT } from "../../redis/redis.constants";
import { RATE_LIMIT_KEY } from "./rate-limit.decorator";
import type { RateLimitRule } from "./rate-limit.types";

// Fixed-window counter per rule, backed by Redis INCR + EXPIRE. Applied
// per-route via @RateLimit(...); routes with no rules attached pass through.
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rules = this.reflector.getAllAndOverride<RateLimitRule[] | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!rules?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();

    for (const rule of rules) {
      const key = `ratelimit:${rule.name}:${this.identify(rule, request)}`;
      const count = await this.redis.incr(key);
      if (count === 1) {
        await this.redis.expire(key, rule.windowSeconds);
      }
      if (count > rule.limit) {
        throw new HttpException(
          { error: "Too Many Requests", message: "Too many requests" },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    return true;
  }

  private identify(rule: RateLimitRule, request: Request): string {
    const ip = request.ip ?? "unknown";
    if (rule.keyBy === "ip+email") {
      const email = typeof request.body?.email === "string" ? request.body.email.toLowerCase() : "unknown";
      return `${ip}:${email}`;
    }
    if (rule.keyBy === "apiKey") {
      // Keyed on the raw presented credential, not a resolved device id --
      // this guard runs BEFORE key verification on /ingest/* (see
      // IngestController), so an invalid/guessed key still gets its own
      // bucket instead of bypassing rate limiting entirely.
      return this.extractBearerToken(request) ?? `${ip}:no-key`;
    }
    return ip;
  }

  private extractBearerToken(request: Request): string | undefined {
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      return undefined;
    }
    return header.slice("Bearer ".length).trim() || undefined;
  }
}
