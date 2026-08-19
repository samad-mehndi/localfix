import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { TicketsController } from "./tickets.controller";
import { TicketsService } from "./tickets.service";

// S3Module and PrismaModule are @Global() -- only AuthModule (for
// JwtGuard/OrgGuard/RolesGuard) needs to be imported explicitly.
@Module({
  imports: [AuthModule],
  controllers: [TicketsController],
  providers: [TicketsService],
})
export class TicketsModule {}
