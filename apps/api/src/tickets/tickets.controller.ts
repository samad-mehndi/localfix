import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import type { OrgRole } from "@prisma/client";
import { CurrentOrgId } from "../auth/current-org-id.decorator";
import { CurrentOrgRole } from "../auth/current-org-role.decorator";
import { CurrentUser } from "../auth/current-user.decorator";
import { OrgGuard } from "../auth/guards/org.guard";
import { JwtGuard } from "../auth/jwt.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import type { AuthenticatedUser } from "../common/types/authenticated-user";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { addCommentSchema, type AddCommentDto } from "./dto/add-comment.schema";
import { assignTicketSchema, type AssignTicketDto } from "./dto/assign-ticket.schema";
import { confirmAttachmentSchema, type ConfirmAttachmentDto } from "./dto/confirm-attachment.schema";
import { createTicketSchema, type CreateTicketDto } from "./dto/create-ticket.schema";
import { listTicketsQuerySchema, type ListTicketsQueryDto } from "./dto/list-tickets-query.schema";
import { presignAttachmentSchema, type PresignAttachmentDto } from "./dto/presign-attachment.schema";
import { updateTicketStatusSchema, type UpdateTicketStatusDto } from "./dto/update-ticket-status.schema";
import type { PresignedUpload } from "./tickets.service";
import { TicketsService } from "./tickets.service";
import type { AttachmentSummary, PublicTicket, TicketDetail, TicketEventSummary } from "./tickets.types";

// Every route here has :orgId in its path, so unlike OrganizationsController
// (which has org-less routes like list-all) OrgGuard can run for the whole
// controller instead of per-method.
@Controller("orgs/:orgId/tickets")
@UseGuards(JwtGuard, OrgGuard)
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentOrgId() orgId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTicketSchema)) body: CreateTicketDto,
  ): Promise<PublicTicket> {
    return this.tickets.create(orgId, user.userId, body);
  }

  @Get()
  list(
    @CurrentOrgId() orgId: string,
    @Query(new ZodValidationPipe(listTicketsQuerySchema)) query: ListTicketsQueryDto,
  ): Promise<PublicTicket[]> {
    return this.tickets.list(orgId, query);
  }

  @Get(":ticketId")
  getDetail(
    @CurrentOrgId() orgId: string,
    @Param("ticketId", ParseUUIDPipe) ticketId: string,
  ): Promise<TicketDetail> {
    return this.tickets.getDetail(orgId, ticketId);
  }

  // Role check beyond OrgGuard's own membership check happens inside the
  // service -- it depends on the ticket's current status/assignee, which
  // RolesGuard (a pure platform_role check) can't see. See
  // ticket-transitions.ts.
  @Patch(":ticketId/status")
  updateStatus(
    @CurrentOrgId() orgId: string,
    @Param("ticketId", ParseUUIDPipe) ticketId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentOrgRole() orgRole: OrgRole | undefined,
    @Body(new ZodValidationPipe(updateTicketStatusSchema)) body: UpdateTicketStatusDto,
  ): Promise<PublicTicket> {
    return this.tickets.transitionStatus(orgId, ticketId, user, orgRole, body);
  }

  @Post(":ticketId/assign")
  @UseGuards(RolesGuard)
  @Roles("admin", "technician")
  assign(
    @CurrentOrgId() orgId: string,
    @Param("ticketId", ParseUUIDPipe) ticketId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(assignTicketSchema)) body: AssignTicketDto,
  ): Promise<PublicTicket> {
    return this.tickets.assign(orgId, ticketId, user.userId, body);
  }

  @Post(":ticketId/comments")
  @HttpCode(HttpStatus.CREATED)
  addComment(
    @CurrentOrgId() orgId: string,
    @Param("ticketId", ParseUUIDPipe) ticketId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(addCommentSchema)) body: AddCommentDto,
  ): Promise<TicketEventSummary> {
    return this.tickets.addComment(orgId, ticketId, user.userId, body);
  }

  @Post(":ticketId/attachments/presign")
  presignAttachment(
    @CurrentOrgId() orgId: string,
    @Param("ticketId", ParseUUIDPipe) ticketId: string,
    @Body(new ZodValidationPipe(presignAttachmentSchema)) body: PresignAttachmentDto,
  ): Promise<PresignedUpload> {
    return this.tickets.presignAttachment(orgId, ticketId, body);
  }

  @Post(":ticketId/attachments/confirm")
  @HttpCode(HttpStatus.CREATED)
  confirmAttachment(
    @CurrentOrgId() orgId: string,
    @Param("ticketId", ParseUUIDPipe) ticketId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(confirmAttachmentSchema)) body: ConfirmAttachmentDto,
  ): Promise<AttachmentSummary> {
    return this.tickets.confirmAttachment(orgId, ticketId, user.userId, body);
  }

  @Get(":ticketId/attachments/:attachmentId/download")
  getAttachmentDownloadUrl(
    @CurrentOrgId() orgId: string,
    @Param("ticketId", ParseUUIDPipe) ticketId: string,
    @Param("attachmentId", ParseUUIDPipe) attachmentId: string,
  ): Promise<{ url: string }> {
    return this.tickets.getAttachmentDownloadUrl(orgId, ticketId, attachmentId);
  }
}
