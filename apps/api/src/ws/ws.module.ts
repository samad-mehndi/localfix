import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { RealtimeGateway } from "./realtime.gateway";

// AuthModule re-exports JwtModule, which is what RealtimeGateway's
// handshake auth needs (JwtService, configured with env.JWT_SECRET).
@Module({
  imports: [AuthModule],
  providers: [RealtimeGateway],
  exports: [RealtimeGateway],
})
export class WsModule {}
