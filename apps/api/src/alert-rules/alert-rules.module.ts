import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AlertRulesController } from "./alert-rules.controller";
import { AlertRulesService } from "./alert-rules.service";

@Module({
  imports: [AuthModule],
  controllers: [AlertRulesController],
  providers: [AlertRulesService],
  exports: [AlertRulesService],
})
export class AlertRulesModule {}
