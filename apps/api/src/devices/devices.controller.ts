import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { CurrentOrgId } from "../auth/current-org-id.decorator";
import { OrgGuard } from "../auth/guards/org.guard";
import { OrgOwnerGuard } from "../auth/guards/org-owner.guard";
import { JwtGuard } from "../auth/jwt.guard";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { DeviceApiKeysService, type IssuedDeviceApiKey } from "./device-api-keys.service";
import { DeviceMetricsService, type MetricSeriesPoint } from "./device-metrics.service";
import { createDeviceSchema, type CreateDeviceDto } from "./dto/create-device.schema";
import { updateDeviceSchema, type UpdateDeviceDto } from "./dto/update-device.schema";
import { DevicesService } from "./devices.service";
import type { DeviceSummary, PublicDevice } from "./devices.types";

// Every route has :orgId in its path, so OrgGuard runs for the whole
// controller (same reasoning as TicketsController). Create/update/delete
// additionally stack OrgOwnerGuard -- reads are open to any org member
// or platform staff, mutations are owner (or admin) only.
@Controller("orgs/:orgId/devices")
@UseGuards(JwtGuard, OrgGuard)
export class DevicesController {
  constructor(
    private readonly devices: DevicesService,
    private readonly apiKeys: DeviceApiKeysService,
    private readonly deviceMetrics: DeviceMetricsService,
  ) {}

  @Get()
  list(@CurrentOrgId() orgId: string): Promise<DeviceSummary[]> {
    return this.devices.list(orgId);
  }

  @Get(":deviceId")
  getDetail(
    @CurrentOrgId() orgId: string,
    @Param("deviceId", ParseUUIDPipe) deviceId: string,
  ): Promise<PublicDevice> {
    return this.devices.getDetail(orgId, deviceId);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OrgOwnerGuard)
  create(
    @CurrentOrgId() orgId: string,
    @Body(new ZodValidationPipe(createDeviceSchema)) body: CreateDeviceDto,
  ): Promise<PublicDevice> {
    return this.devices.create(orgId, body);
  }

  @Patch(":deviceId")
  @UseGuards(OrgOwnerGuard)
  update(
    @CurrentOrgId() orgId: string,
    @Param("deviceId", ParseUUIDPipe) deviceId: string,
    @Body(new ZodValidationPipe(updateDeviceSchema)) body: UpdateDeviceDto,
  ): Promise<PublicDevice> {
    return this.devices.update(orgId, deviceId, body);
  }

  @Delete(":deviceId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(OrgOwnerGuard)
  remove(@CurrentOrgId() orgId: string, @Param("deviceId", ParseUUIDPipe) deviceId: string): Promise<void> {
    return this.devices.remove(orgId, deviceId);
  }

  // Issuing again while a key is live rotates it -- see
  // DeviceApiKeysService.issue.
  @Post(":deviceId/api-key")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OrgOwnerGuard)
  issueApiKey(
    @CurrentOrgId() orgId: string,
    @Param("deviceId", ParseUUIDPipe) deviceId: string,
  ): Promise<IssuedDeviceApiKey> {
    return this.apiKeys.issue(orgId, deviceId);
  }

  @Delete(":deviceId/api-key")
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(OrgOwnerGuard)
  revokeApiKey(@CurrentOrgId() orgId: string, @Param("deviceId", ParseUUIDPipe) deviceId: string): Promise<void> {
    return this.apiKeys.revoke(orgId, deviceId);
  }

  // 96 points (15-min buckets over a fixed 24h window), not raw
  // heartbeat rows -- see DeviceMetricsService. Read-only, so no
  // OrgOwnerGuard: same access as device detail.
  @Get(":deviceId/metrics/series")
  getMetricSeries(
    @CurrentOrgId() orgId: string,
    @Param("deviceId", ParseUUIDPipe) deviceId: string,
  ): Promise<MetricSeriesPoint[]> {
    return this.deviceMetrics.getSeries(orgId, deviceId);
  }
}
