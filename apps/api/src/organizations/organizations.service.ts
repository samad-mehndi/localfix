import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type Organization, type OrgMembership } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { AddMemberDto } from "./dto/add-member.schema";
import type { CreateOrganizationDto } from "./dto/create-organization.schema";
import type { UpdateMemberRoleDto } from "./dto/update-member-role.schema";
import type { UpdateOrganizationDto } from "./dto/update-organization.schema";
import { toOrgMemberSummary, toPublicOrganization, type OrgMemberSummary, type PublicOrganization } from "./organizations.types";
import { slugify } from "./slug.util";

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateOrganizationDto): Promise<PublicOrganization> {
    const slug = dto.slug ?? slugify(dto.name);

    try {
      const org = await this.prisma.organization.create({ data: { name: dto.name, slug } });
      return toPublicOrganization(org);
    } catch (error) {
      throw this.mapSlugConflict(error);
    }
  }

  async list(): Promise<PublicOrganization[]> {
    const orgs = await this.prisma.organization.findMany({ orderBy: { name: "asc" } });
    return orgs.map(toPublicOrganization);
  }

  async getById(orgId: string): Promise<PublicOrganization> {
    const org = await this.findOrgOrThrow(orgId);
    return toPublicOrganization(org);
  }

  async update(orgId: string, dto: UpdateOrganizationDto): Promise<PublicOrganization> {
    await this.findOrgOrThrow(orgId);

    try {
      const org = await this.prisma.organization.update({ where: { id: orgId }, data: dto });
      return toPublicOrganization(org);
    } catch (error) {
      throw this.mapSlugConflict(error);
    }
  }

  async addMember(orgId: string, dto: AddMemberDto): Promise<OrgMemberSummary> {
    await this.findOrgOrThrow(orgId);

    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) {
      throw new NotFoundException("No user with this email exists yet");
    }
    if (user.platformRole) {
      throw new ConflictException("Platform admins and technicians cannot be added as org members");
    }

    try {
      const membership = await this.prisma.orgMembership.create({
        data: { userId: user.id, organizationId: orgId, role: dto.role },
        include: { user: true },
      });
      return toOrgMemberSummary(membership);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException("User is already a member of this organization");
      }
      throw error;
    }
  }

  async listMembers(orgId: string): Promise<OrgMemberSummary[]> {
    await this.findOrgOrThrow(orgId);

    const memberships = await this.prisma.orgMembership.findMany({
      where: { organizationId: orgId },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    });
    return memberships.map(toOrgMemberSummary);
  }

  async updateMemberRole(orgId: string, userId: string, dto: UpdateMemberRoleDto): Promise<OrgMemberSummary> {
    await this.findMembershipOrThrow(orgId, userId);

    const membership = await this.prisma.orgMembership.update({
      where: { userId_organizationId: { userId, organizationId: orgId } },
      data: { role: dto.role },
      include: { user: true },
    });
    return toOrgMemberSummary(membership);
  }

  async removeMember(orgId: string, userId: string): Promise<void> {
    await this.findMembershipOrThrow(orgId, userId);

    await this.prisma.orgMembership.delete({
      where: { userId_organizationId: { userId, organizationId: orgId } },
    });
  }

  private async findOrgOrThrow(orgId: string): Promise<Organization> {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      throw new NotFoundException("Organization not found");
    }
    return org;
  }

  private async findMembershipOrThrow(orgId: string, userId: string): Promise<OrgMembership> {
    const membership = await this.prisma.orgMembership.findUnique({
      where: { userId_organizationId: { userId, organizationId: orgId } },
    });
    if (!membership) {
      throw new NotFoundException("Membership not found");
    }
    return membership;
  }

  private mapSlugConflict(error: unknown): unknown {
    if (this.isUniqueViolation(error)) {
      return new ConflictException("An organization with this slug already exists");
    }
    return error;
  }

  private isUniqueViolation(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
  }
}
