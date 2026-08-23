import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { WsModule } from "../ws/ws.module";
import { TicketsController } from "./tickets.controller";
import { TicketsService } from "./tickets.service";

// S3Module and PrismaModule are @Global() -- only AuthModule (for
// JwtGuard/OrgGuard/RolesGuard) and WsModule (for RealtimeGateway) need
// to be imported explicitly.
@Module({
  imports: [AuthModule, WsModule],
  controllers: [TicketsController],
  providers: [TicketsService],
})
export class TicketsModule {}
