import type { Device } from "@prisma/client";

// Attached by DeviceApiKeyGuard (apps/api/src/auth/guards/device-api-key.guard.ts)
// after it verifies the presented key. Only valid on /ingest/* routes --
// these are never behind JwtGuard/OrgGuard, so request.user is never set
// there.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- required to augment Express's own global namespace
  namespace Express {
    interface Request {
      device?: Device;
    }
  }
}

export {};
