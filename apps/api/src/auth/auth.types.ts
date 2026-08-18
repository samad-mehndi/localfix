import type { PlatformRole, User } from "@prisma/client";

// JWT payload. Deliberately excludes org roles -- memberships can change
// between token issuance and use, so OrgGuard (Day 4) reads them fresh
// per request instead. See ARCHITECTURE.md §4-5.
export interface AccessTokenPayload {
  sub: string;
  platformRole: PlatformRole | null;
}

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  platformRole: PlatformRole | null;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    platformRole: user.platformRole,
  };
}
