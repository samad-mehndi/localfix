import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DeviceApiKeysService } from "./device-api-keys.service";
import { DevicesController } from "./devices.controller";
import { DevicesService } from "./devices.service";

@Module({
  imports: [AuthModule],
  controllers: [DevicesController],
  providers: [DevicesService, DeviceApiKeysService],
})
export class DevicesModule {}
