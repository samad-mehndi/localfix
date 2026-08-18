import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { CurrentOrgId } from "../auth/current-org-id.decorator";
import { OrgGuard } from "../auth/guards/org.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { JwtGuard } from "../auth/jwt.guard";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { addMemberSchema, type AddMemberDto } from "./dto/add-member.schema";
import { createOrganizationSchema, type CreateOrganizationDto } from "./dto/create-organization.schema";
import { updateMemberRoleSchema, type UpdateMemberRoleDto } from "./dto/update-member-role.schema";
import { updateOrganizationSchema, type UpdateOrganizationDto } from "./dto/update-organization.schema";
import { OrganizationsService } from "./organizations.service";
import type { OrgMemberSummary, PublicOrganization } from "./organizations.types";

// Every /orgs/:orgId route runs OrgGuard (ARCHITECTURE.md §4): it verifies
// the caller has an org_memberships row for :orgId (or a platform role),
// then attaches the verified orgId to the request -- read via
// @CurrentOrgId() rather than @Param(), so services only ever see an
// orgId OrgGuard has already vouched for. Member-mutating routes stack
// RolesGuard('admin') on top, and rely on OrgGuard running first: a
// non-admin from another org gets 404 from OrgGuard before RolesGuard's
// 403 would even apply, so cross-tenant probing never distinguishes
// "wrong org" from "wrong role."
@Controller("orgs")
@UseGuards(JwtGuard)
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RolesGuard)
  @Roles("admin")
  create(
    @Body(new ZodValidationPipe(createOrganizationSchema)) body: CreateOrganizationDto,
  ): Promise<PublicOrganization> {
    return this.organizations.create(body);
  }

  @Get()
  list(): Promise<PublicOrganization[]> {
    return this.organizations.list();
  }

  @Get(":orgId")
  @UseGuards(OrgGuard)
  getById(@CurrentOrgId() orgId: string): Promise<PublicOrganization> {
    return this.organizations.getById(orgId);
  }

  @Patch(":orgId")
  @UseGuards(OrgGuard, RolesGuard)
  @Roles("admin")
  update(
    @CurrentOrgId() orgId: string,
    @Body(new ZodValidationPipe(updateOrganizationSchema)) body: UpdateOrganizationDto,
  ): Promise<PublicOrganization> {
    return this.organizations.update(orgId, body);
  }

  @Post(":orgId/members")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OrgGuard, RolesGuard)
  @Roles("admin")
  addMember(
    @CurrentOrgId() orgId: string,
    @Body(new ZodValidationPipe(addMemberSchema)) body: AddMemberDto,
  ): Promise<OrgMemberSummary> {
    return this.organizations.addMember(orgId, body);
  }

  @Get(":orgId/members")
  @UseGuards(OrgGuard)
  listMembers(@CurrentOrgId() orgId: string): Promise<OrgMemberSummary[]> {
    return this.organizations.listMembers(orgId);
  }

  @Patch(":orgId/members/:userId")
  @UseGuards(OrgGuard, RolesGuard)
  @Roles("admin")
  updateMemberRole(
    @CurrentOrgId() orgId: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body(new ZodValidationPipe(updateMemberRoleSchema)) body: UpdateMemberRoleDto,
  ): Promise<OrgMemberSummary> {
    return this.organizations.updateMemberRole(orgId, userId, body);
  }

  @Delete(":orgId/members/:userId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(OrgGuard, RolesGuard)
  @Roles("admin")
  removeMember(@CurrentOrgId() orgId: string, @Param("userId", ParseUUIDPipe) userId: string): Promise<void> {
    return this.organizations.removeMember(orgId, userId);
  }
}
