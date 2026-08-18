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

// Every route below requires a valid JWT; mutations additionally require
// the platform `admin` role, since that's the only affiliation we can
// verify without per-org authorization. There is NO tenant scoping here --
// any authenticated user can read any org or its member list. OrgGuard
// (Day 4) is what will let an org's own owner manage it instead of
// requiring platform admin for every mutation.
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

  @Get(":id")
  getById(@Param("id", ParseUUIDPipe) id: string): Promise<PublicOrganization> {
    return this.organizations.getById(id);
  }

  @Patch(":id")
  @UseGuards(RolesGuard)
  @Roles("admin")
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateOrganizationSchema)) body: UpdateOrganizationDto,
  ): Promise<PublicOrganization> {
    return this.organizations.update(id, body);
  }

  @Post(":id/members")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RolesGuard)
  @Roles("admin")
  addMember(
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(addMemberSchema)) body: AddMemberDto,
  ): Promise<OrgMemberSummary> {
    return this.organizations.addMember(id, body);
  }

  @Get(":id/members")
  listMembers(@Param("id", ParseUUIDPipe) id: string): Promise<OrgMemberSummary[]> {
    return this.organizations.listMembers(id);
  }

  @Patch(":id/members/:userId")
  @UseGuards(RolesGuard)
  @Roles("admin")
  updateMemberRole(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body(new ZodValidationPipe(updateMemberRoleSchema)) body: UpdateMemberRoleDto,
  ): Promise<OrgMemberSummary> {
    return this.organizations.updateMemberRole(id, userId, body);
  }

  @Delete(":id/members/:userId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(RolesGuard)
  @Roles("admin")
  removeMember(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("userId", ParseUUIDPipe) userId: string,
  ): Promise<void> {
    return this.organizations.removeMember(id, userId);
  }
}
