import { Controller, Get, UseGuards } from "@nestjs/common";
import { CurrentOrgId } from "../auth/current-org-id.decorator";
import { OrgGuard } from "../auth/guards/org.guard";
import { JwtGuard } from "../auth/jwt.guard";
import { DevicesService } from "./devices.service";
import type { DeviceSummary } from "./devices.types";

// List-only, for the ticket-creation device picker (Day 6). Full asset
// management is Day 7/8.
@Controller("orgs/:orgId/devices")
@UseGuards(JwtGuard, OrgGuard)
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Get()
  list(@CurrentOrgId() orgId: string): Promise<DeviceSummary[]> {
    return this.devices.list(orgId);
  }
}
