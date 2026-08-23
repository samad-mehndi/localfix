import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { QueuesModule } from "../jobs/queues.module";
import { WsModule } from "../ws/ws.module";
import { IngestController } from "./ingest.controller";
import { IngestService } from "./ingest.service";

@Module({
  // QueuesModule owns the one-and-only registerQueue() call per queue
  // name -- see the comment there for why a second registration is
  // actively harmful, not just redundant.
  imports: [AuthModule, WsModule, QueuesModule],
  controllers: [IngestController],
  providers: [IngestService],
})
export class IngestModule {}
