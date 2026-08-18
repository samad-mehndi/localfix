import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { PlatformRole } from "@prisma/client";
import type { Request } from "express";
import { ROLES_KEY } from "./roles.decorator";

// Must run after JwtGuard -- it reads request.user, which only JwtGuard sets.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<PlatformRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const platformRole = request.user?.platformRole;
    if (!platformRole || !requiredRoles.includes(platformRole)) {
      throw new ForbiddenException("Insufficient platform role");
    }

    return true;
  }
}
