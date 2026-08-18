import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class OrgGuard implements CanActivate {
  constructor(private prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    const orgId = request.params.orgId;
    const user = request.user;

    if (!user) {
        throw new UnauthorizedException('OrgGuard requires JwtGuard to run first');
    }

    if (!orgId) {
      throw new Error('OrgGuard used on a route without an :orgId param');
    }

    const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!UUID_PATTERN.test(orgId)) {
        throw new NotFoundException();
    }

    if (user.platformRole === 'admin' || user.platformRole === 'technician') {
      request.orgId = orgId;
      return true;
    }

    const membership = await this.prisma.orgMembership.findUnique({
      where: {
        userId_organizationId: {
          userId: user.userId,
          organizationId: orgId,
        },
      },
    });

    if (!membership) {
      throw new NotFoundException();
    }

    request.orgId = orgId;
    request.orgRole = membership.role;

    return true;
  }
}