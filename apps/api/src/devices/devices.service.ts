import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { toDeviceSummary, type DeviceSummary } from "./devices.types";

@Injectable()
export class DevicesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(orgId: string): Promise<DeviceSummary[]> {
    const devices = await this.prisma.device.findMany({
      where: { organizationId: orgId },
      orderBy: { name: "asc" },
    });
    return devices.map(toDeviceSummary);
  }
}
