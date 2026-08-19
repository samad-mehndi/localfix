import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { OrgRole } from "@prisma/client";
import type { Request } from "express";
import type {} from "../common/types/org-context";

// The caller's role within the guard-verified org -- undefined for
// platform admin/technician, since OrgGuard bypasses the membership
// lookup for them (see org.guard.ts).
export const CurrentOrgRole = createParamDecorator((_: unknown, ctx: ExecutionContext): OrgRole | undefined => {
  const request = ctx.switchToHttp().getRequest<Request>();
  return request.orgRole;
});
