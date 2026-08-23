import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Put, UseGuards } from "@nestjs/common";
import { METRIC_NAMES, type MetricName } from "@localfix/shared";
import { z } from "zod";
import { CurrentOrgId } from "../auth/current-org-id.decorator";
import { OrgGuard } from "../auth/guards/org.guard";
import { OrgOwnerGuard } from "../auth/guards/org-owner.guard";
import { JwtGuard } from "../auth/jwt.guard";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { AlertRulesService } from "./alert-rules.service";
import type { ResolvedAlertRule } from "./alert-rules.types";
import { upsertAlertRuleSchema, type UpsertAlertRuleDto } from "./dto/upsert-alert-rule.schema";

const metricParamSchema = z.enum(METRIC_NAMES);

// Reads are open to any org member (or platform staff, via OrgGuard's own
// bypass) -- writes are owner-only, same split as DevicesController.
@Controller("orgs/:orgId/alert-rules")
@UseGuards(JwtGuard, OrgGuard)
export class AlertRulesController {
  constructor(private readonly alertRules: AlertRulesService) {}

  @Get()
  list(@CurrentOrgId() orgId: string): Promise<ResolvedAlertRule[]> {
    return this.alertRules.listResolved(orgId);
  }

  @Put(":metric")
  @UseGuards(OrgOwnerGuard)
  upsert(
    @CurrentOrgId() orgId: string,
    @Param("metric", new ZodValidationPipe(metricParamSchema)) metric: MetricName,
    @Body(new ZodValidationPipe(upsertAlertRuleSchema)) body: UpsertAlertRuleDto,
  ): Promise<ResolvedAlertRule> {
    return this.alertRules.upsertOverride(orgId, metric, body);
  }

  @Delete(":metric")
  @UseGuards(OrgOwnerGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentOrgId() orgId: string,
    @Param("metric", new ZodValidationPipe(metricParamSchema)) metric: MetricName,
  ): Promise<void> {
    return this.alertRules.deleteOverride(orgId, metric);
  }
}
