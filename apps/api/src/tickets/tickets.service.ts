import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { EventType, OrgRole, Prisma, Ticket } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { S3Service } from "../storage/s3.service";
import { RealtimeGateway } from "../ws/realtime.gateway";
import type { AuthenticatedUser } from "../common/types/authenticated-user";
import type { AddCommentDto } from "./dto/add-comment.schema";
import type { AssignTicketDto } from "./dto/assign-ticket.schema";
import type { ConfirmAttachmentDto } from "./dto/confirm-attachment.schema";
import type { CreateTicketDto } from "./dto/create-ticket.schema";
import type { ListTicketsQueryDto } from "./dto/list-tickets-query.schema";
import type { PresignAttachmentDto } from "./dto/presign-attachment.schema";
import type { UpdateTicketStatusDto } from "./dto/update-ticket-status.schema";
import { findTransitionRule } from "./ticket-transitions";
import {
  toAttachmentSummary,
  toPublicTicket,
  toTicketEventSummary,
  type AttachmentSummary,
  type PublicTicket,
  type TicketDetail,
  type TicketEventSummary,
} from "./tickets.types";

export interface PresignedUpload {
  uploadUrl: string;
  s3Key: string;
}

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly realtime: RealtimeGateway,
  ) {}

  async create(orgId: string, userId: string, dto: CreateTicketDto): Promise<PublicTicket> {
    if (dto.deviceId) {
      await this.findOrgDeviceOrThrow(orgId, dto.deviceId);
    }

    const ticket = await this.prisma.$transaction(async (tx) => {
      const created = await tx.ticket.create({
        data: {
          organizationId: orgId,
          deviceId: dto.deviceId,
          createdBy: userId,
          title: dto.title,
          description: dto.description,
          priority: dto.priority,
          source: "user_reported",
          status: "open",
        },
      });
      await tx.ticketEvent.create({
        data: { ticketId: created.id, actorId: userId, type: "created", payload: {} },
      });
      return created;
    });

    const publicTicket = toPublicTicket(ticket);
    this.realtime.emitTicketUpdated(orgId, publicTicket);
    return publicTicket;
  }

  async list(orgId: string, filters: ListTicketsQueryDto): Promise<PublicTicket[]> {
    const tickets = await this.prisma.ticket.findMany({
      where: {
        organizationId: orgId,
        status: filters.status,
        priority: filters.priority,
        deviceId: filters.deviceId,
      },
      orderBy: { createdAt: "desc" },
    });
    return tickets.map(toPublicTicket);
  }

  async getDetail(orgId: string, ticketId: string): Promise<TicketDetail> {
    const ticket = await this.findOrgTicketOrThrow(orgId, ticketId);
    const [events, attachments] = await Promise.all([
      this.prisma.ticketEvent.findMany({ where: { ticketId }, orderBy: { createdAt: "asc" } }),
      this.prisma.attachment.findMany({ where: { ticketId }, orderBy: { createdAt: "asc" } }),
    ]);

    return {
      ...toPublicTicket(ticket),
      events: events.map(toTicketEventSummary),
      attachments: attachments.map(toAttachmentSummary),
    };
  }

  // See ticket-transitions.ts for the legal-edge table and who may invoke
  // each one. Illegal edges (including everything out of `closed`) 409;
  // legal edges the caller isn't allowed to make 403.
  async transitionStatus(
    orgId: string,
    ticketId: string,
    caller: AuthenticatedUser,
    orgRole: OrgRole | undefined,
    dto: UpdateTicketStatusDto,
  ): Promise<PublicTicket> {
    const ticket = await this.findOrgTicketOrThrow(orgId, ticketId);

    const rule = findTransitionRule(ticket.status, dto.status);
    if (!rule) {
      throw new ConflictException(`Cannot transition a ticket from "${ticket.status}" to "${dto.status}"`);
    }
    if (!rule.check({ user: caller, orgRole, ticket })) {
      throw new ForbiddenException("You do not have permission to make this transition");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.TicketUpdateInput = { status: dto.status };
      if (ticket.status === "in_progress" && dto.status === "awaiting_approval") {
        data.resolvedAt = new Date();
      } else if (ticket.status === "awaiting_approval" && dto.status === "closed") {
        data.closedAt = new Date();
      } else if (ticket.status === "awaiting_approval" && dto.status === "in_progress") {
        // Rejected: work isn't actually done after all.
        data.resolvedAt = null;
      }

      const ticketRow = await tx.ticket.update({ where: { id: ticketId }, data });
      await tx.ticketEvent.create({
        data: {
          ticketId,
          actorId: caller.userId,
          type: rule.eventType,
          payload: { from: ticket.status, to: dto.status },
        },
      });
      return ticketRow;
    });

    const publicTicket = toPublicTicket(updated);
    this.realtime.emitTicketUpdated(orgId, publicTicket);
    return publicTicket;
  }

  async assign(orgId: string, ticketId: string, callerId: string, dto: AssignTicketDto): Promise<PublicTicket> {
    const ticket = await this.findOrgTicketOrThrow(orgId, ticketId);

    if (dto.technicianId) {
      const technician = await this.prisma.user.findUnique({ where: { id: dto.technicianId } });
      if (!technician) {
        throw new NotFoundException("Technician not found");
      }
      if (technician.platformRole !== "technician") {
        throw new ConflictException("Target user is not a technician");
      }
    }

    const eventType: EventType = dto.technicianId ? "assigned" : "unassigned";

    const updated = await this.prisma.$transaction(async (tx) => {
      const ticketRow = await tx.ticket.update({
        where: { id: ticketId },
        data: { assignedTo: dto.technicianId },
      });
      await tx.ticketEvent.create({
        data: {
          ticketId,
          actorId: callerId,
          type: eventType,
          payload: { previousAssignee: ticket.assignedTo, newAssignee: dto.technicianId },
        },
      });
      return ticketRow;
    });

    const publicTicket = toPublicTicket(updated);
    this.realtime.emitTicketUpdated(orgId, publicTicket);
    return publicTicket;
  }

  async addComment(orgId: string, ticketId: string, userId: string, dto: AddCommentDto): Promise<TicketEventSummary> {
    await this.findOrgTicketOrThrow(orgId, ticketId);

    const event = await this.prisma.ticketEvent.create({
      data: { ticketId, actorId: userId, type: "comment", payload: { text: dto.text } },
    });
    return toTicketEventSummary(event);
  }

  async presignAttachment(orgId: string, ticketId: string, dto: PresignAttachmentDto): Promise<PresignedUpload> {
    await this.findOrgTicketOrThrow(orgId, ticketId);

    const s3Key = this.s3.buildAttachmentKey(ticketId, dto.fileName);
    const uploadUrl = await this.s3.createPresignedUploadUrl(s3Key);
    return { uploadUrl, s3Key };
  }

  // Reads size/content-type back from storage rather than trusting the
  // client a second time -- see S3Service.headObject.
  async confirmAttachment(
    orgId: string,
    ticketId: string,
    userId: string,
    dto: ConfirmAttachmentDto,
  ): Promise<AttachmentSummary> {
    await this.findOrgTicketOrThrow(orgId, ticketId);

    if (!dto.s3Key.startsWith(`tickets/${ticketId}/`)) {
      throw new ConflictException("s3Key does not belong to this ticket");
    }

    const uploaded = await this.s3.headObject(dto.s3Key);
    if (!uploaded) {
      throw new NotFoundException("Upload not found -- did the PUT to the presigned URL complete?");
    }

    const attachment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.attachment.create({
        data: {
          ticketId,
          uploadedBy: userId,
          s3Key: dto.s3Key,
          fileName: dto.fileName,
          mimeType: uploaded.contentType,
          sizeBytes: uploaded.sizeBytes,
        },
      });
      await tx.ticketEvent.create({
        data: {
          ticketId,
          actorId: userId,
          type: "attachment_added",
          payload: { fileName: dto.fileName, sizeBytes: uploaded.sizeBytes },
        },
      });
      return created;
    });

    return toAttachmentSummary(attachment);
  }

  async getAttachmentDownloadUrl(orgId: string, ticketId: string, attachmentId: string): Promise<{ url: string }> {
    await this.findOrgTicketOrThrow(orgId, ticketId);

    const attachment = await this.prisma.attachment.findUnique({ where: { id: attachmentId } });
    if (!attachment || attachment.ticketId !== ticketId) {
      throw new NotFoundException("Attachment not found");
    }

    const url = await this.s3.createPresignedDownloadUrl(attachment.s3Key);
    return { url };
  }

  private async findOrgTicketOrThrow(orgId: string, ticketId: string): Promise<Ticket> {
    const ticket = await this.prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!ticket || ticket.organizationId !== orgId) {
      throw new NotFoundException("Ticket not found");
    }
    return ticket;
  }

  private async findOrgDeviceOrThrow(orgId: string, deviceId: string): Promise<void> {
    const device = await this.prisma.device.findUnique({ where: { id: deviceId } });
    if (!device || device.organizationId !== orgId) {
      throw new NotFoundException("Device not found");
    }
  }
}
