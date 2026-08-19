import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import type { Request } from "express";

// Must run after OrgGuard -- reads request.orgRole, which only OrgGuard
// sets. Platform admins bypass (they bypass OrgGuard's own membership
// check too, so they have no orgRole to check against -- same
// admin-as-universal-override precedent as ticket-transitions.ts).
// Technicians do NOT get a pass here: they work assigned tickets, they
// don't manage a business's own asset registry.
@Injectable()
export class OrgOwnerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    if (request.user?.platformRole === "admin") {
      return true;
    }
    if (request.orgRole !== "owner") {
      throw new ForbiddenException("Only the organization owner can perform this action");
    }
    return true;
  }
}
