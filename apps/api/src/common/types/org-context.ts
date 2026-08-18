import type { OrgRole } from "@prisma/client";

// Attached by OrgGuard (apps/api/src/auth/guards/org.guard.ts) after it
// verifies the caller may act on :orgId. orgRole is only set for business
// users -- platform admins/technicians bypass the membership check, so
// they have no org role.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- required to augment Express's own global namespace
  namespace Express {
    interface Request {
      orgId?: string;
      orgRole?: OrgRole;
    }
  }
}

export {};
