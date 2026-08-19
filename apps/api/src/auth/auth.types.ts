import type { OrgRole, PlatformRole, User } from "@prisma/client";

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

// The orgs the current user belongs to -- what the web app's org switcher
// and orgSlug resolution are built from. Platform admins/technicians have
// no org_memberships rows, so this is empty for them; they aren't the
// business portal's audience.
export interface MyOrganization {
  id: string;
  name: string;
  slug: string;
  role: OrgRole;
}
