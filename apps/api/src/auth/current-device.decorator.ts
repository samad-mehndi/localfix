import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { Device } from "@prisma/client";
import type { Request } from "express";
import type {} from "../common/types/device-context";

// The guard-verified device -- only valid on routes behind
// DeviceApiKeyGuard (i.e. /ingest/*).
export const CurrentDevice = createParamDecorator((_: unknown, ctx: ExecutionContext): Device => {
  const request = ctx.switchToHttp().getRequest<Request>();
  return request.device as Device;
});
