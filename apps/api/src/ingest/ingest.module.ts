import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { WsModule } from "../ws/ws.module";
import { IngestController } from "./ingest.controller";
import { IngestService } from "./ingest.service";

@Module({
  imports: [AuthModule, WsModule],
  controllers: [IngestController],
  providers: [IngestService],
})
export class IngestModule {}
