import { Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import { OPS_ROOM, orgRoom, techRoom, WS_DEVICE_STATUS, WS_JOIN_ORG, WS_LEAVE_ORG, WS_TICKET_UPDATED } from "@localfix/shared";
import type { Server, Socket } from "socket.io";
import { PrismaService } from "../prisma/prisma.service";
import type { AccessTokenPayload } from "../auth/auth.types";
import { joinOrgSchema } from "./dto/join-org.schema";
import type { DeviceStatusChangedEvent, TicketUpdatedEvent } from "./ws.types";

interface SocketUser {
  userId: string;
  platformRole: AccessTokenPayload["platformRole"];
}

type JoinOrgAck = { ok: true; orgId: string } | { ok: false; error: string };

// Rooms are never trusted from the client -- see handleJoinOrg. This
// mirrors OrgGuard's REST-side rule (ARCHITECTURE.md §4): a client can
// *ask* to join org:{id}, but membership is re-checked against
// org_memberships fresh, every time, server-side.
@WebSocketGateway({ cors: false })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  private server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  // Runs once, at server startup -- not per-connection. socket.io
  // middleware registered here gates every connection attempt before
  // `connection` fires, so an unauthenticated socket never reaches
  // handleConnection at all.
  afterInit(server: Server): void {
    server.use((socket, next) => {
      this.authenticate(socket)
        .then((user) => {
          (socket.data as { user: SocketUser }).user = user;
          next();
        })
        .catch(() => next(new Error("Unauthorized")));
    });
  }

  // Rooms decided from the verified JWT alone -- never from anything the
  // client sends -- so these two need no membership check beyond "is this
  // the right user."
  async handleConnection(socket: Socket): Promise<void> {
    const user = this.getUser(socket);
    await socket.join(techRoom(user.userId));
    if (user.platformRole === "admin" || user.platformRole === "technician") {
      await socket.join(OPS_ROOM);
    }
    this.logger.debug(`socket ${socket.id} connected (user ${user.userId})`);
  }

  @SubscribeMessage(WS_JOIN_ORG)
  async handleJoinOrg(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown): Promise<JoinOrgAck> {
    const parsed = joinOrgSchema.safeParse(body);
    if (!parsed.success) {
      return { ok: false, error: "orgId must be a UUID" };
    }
    const { orgId } = parsed.data;
    const user = this.getUser(socket);

    const isMember =
      user.platformRole === "admin" ||
      user.platformRole === "technician" ||
      (await this.prisma.orgMembership.findUnique({
        where: { userId_organizationId: { userId: user.userId, organizationId: orgId } },
      })) !== null;

    if (!isMember) {
      return { ok: false, error: "Not a member of this organization" };
    }

    await socket.join(orgRoom(orgId));
    return { ok: true, orgId };
  }

  @SubscribeMessage(WS_LEAVE_ORG)
  async handleLeaveOrg(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown): Promise<void> {
    const parsed = joinOrgSchema.safeParse(body);
    if (parsed.success) {
      await socket.leave(orgRoom(parsed.data.orgId));
    }
  }

  emitDeviceStatusChanged(orgId: string, event: DeviceStatusChangedEvent): void {
    this.server.to(orgRoom(orgId)).emit(WS_DEVICE_STATUS, event);
  }

  emitTicketUpdated(orgId: string, event: TicketUpdatedEvent): void {
    this.server.to(orgRoom(orgId)).emit(WS_TICKET_UPDATED, event);
  }

  private getUser(socket: Socket): SocketUser {
    const user = (socket.data as { user?: SocketUser }).user;
    if (!user) {
      // Unreachable: the afterInit middleware rejects the handshake
      // before `connection` (and therefore any message handler) fires.
      throw new Error("Socket connected without an authenticated user");
    }
    return user;
  }

  private async authenticate(socket: Socket): Promise<SocketUser> {
    const token = this.extractToken(socket);
    if (!token) {
      throw new Error("Missing token");
    }
    const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    return { userId: payload.sub, platformRole: payload.platformRole };
  }

  private extractToken(socket: Socket): string | undefined {
    const fromAuth = socket.handshake.auth?.token;
    if (typeof fromAuth === "string" && fromAuth) {
      return fromAuth;
    }
    const header = socket.handshake.headers.authorization;
    if (typeof header === "string" && header.startsWith("Bearer ")) {
      return header.slice("Bearer ".length).trim() || undefined;
    }
    return undefined;
  }
}
