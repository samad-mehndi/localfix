import { SetMetadata } from "@nestjs/common";
import type { RateLimitRule } from "./rate-limit.types";

export const RATE_LIMIT_KEY = "rate_limit_rules";

export const RateLimit = (...rules: RateLimitRule[]) => SetMetadata(RATE_LIMIT_KEY, rules);
