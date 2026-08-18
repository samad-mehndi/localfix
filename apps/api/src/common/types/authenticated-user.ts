import type { PlatformRole } from "@prisma/client";

export interface AuthenticatedUser {
  userId: string;
  platformRole: PlatformRole | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- required to augment Express's own global namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export {};
