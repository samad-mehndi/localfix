import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type Device } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { CreateDeviceDto } from "./dto/create-device.schema";
import type { UpdateDeviceDto } from "./dto/update-device.schema";
import { toDeviceSummary, toPublicDevice, type DeviceSummary, type PublicDevice } from "./devices.types";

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

  async getDetail(orgId: string, deviceId: string): Promise<PublicDevice> {
    const device = await this.findOrgDeviceOrThrow(orgId, deviceId);
    return toPublicDevice(device);
  }

  async create(orgId: string, dto: CreateDeviceDto): Promise<PublicDevice> {
    try {
      const device = await this.prisma.device.create({
        data: {
          organizationId: orgId,
          name: dto.name,
          category: dto.category,
          hostname: dto.hostname,
          os: dto.os,
          ipAddress: dto.ipAddress,
        },
      });
      return toPublicDevice(device);
    } catch (error) {
      throw this.mapNameConflict(error);
    }
  }

  async update(orgId: string, deviceId: string, dto: UpdateDeviceDto): Promise<PublicDevice> {
    await this.findOrgDeviceOrThrow(orgId, deviceId);

    try {
      const device = await this.prisma.device.update({ where: { id: deviceId }, data: dto });
      return toPublicDevice(device);
    } catch (error) {
      throw this.mapNameConflict(error);
    }
  }

  async remove(orgId: string, deviceId: string): Promise<void> {
    await this.findOrgDeviceOrThrow(orgId, deviceId);
    await this.prisma.device.delete({ where: { id: deviceId } });
  }

  private async findOrgDeviceOrThrow(orgId: string, deviceId: string): Promise<Device> {
    const device = await this.prisma.device.findUnique({ where: { id: deviceId } });
    if (!device || device.organizationId !== orgId) {
      throw new NotFoundException("Device not found");
    }
    return device;
  }

  private mapNameConflict(error: unknown): unknown {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return new ConflictException("A device with this name already exists in this organization");
    }
    return error;
  }
}
