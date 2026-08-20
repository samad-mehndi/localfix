import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import type { Device } from "@prisma/client";
import { CurrentDevice } from "../auth/current-device.decorator";
import { DeviceApiKeyGuard } from "../auth/guards/device-api-key.guard";
import { RateLimit } from "../common/rate-limit/rate-limit.decorator";
import { RateLimitGuard } from "../common/rate-limit/rate-limit.guard";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { heartbeatSchema, type HeartbeatDto } from "./dto/heartbeat.schema";
import { IngestService, type HeartbeatResult } from "./ingest.service";

// Authenticated by device API key, NOT JWT (ARCHITECTURE.md §2.2/§5) --
// no JwtGuard/OrgGuard anywhere on this controller. RateLimitGuard runs
// BEFORE DeviceApiKeyGuard: it keys off the raw presented credential, so
// even a flood of invalid/guessed keys gets throttled by IP before ever
// reaching the DB lookup.
@Controller("ingest")
@UseGuards(RateLimitGuard, DeviceApiKeyGuard)
export class IngestController {
  constructor(private readonly ingest: IngestService) {}

  @Post("heartbeat")
  @HttpCode(HttpStatus.OK)
  @RateLimit(
    { name: "ingest-heartbeat-ip", limit: 60, windowSeconds: 60, keyBy: "ip" },
    { name: "ingest-heartbeat-key", limit: 10, windowSeconds: 60, keyBy: "apiKey" },
  )
  heartbeat(
    @CurrentDevice() device: Device,
    @Body(new ZodValidationPipe(heartbeatSchema)) body: HeartbeatDto,
  ): Promise<HeartbeatResult> {
    return this.ingest.handleHeartbeat(device, body);
  }
}
