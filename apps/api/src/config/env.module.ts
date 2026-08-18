import { Global, Module } from "@nestjs/common";
import { ENV } from "./env.constants";
import { parseEnv } from "./env.schema";

@Global()
@Module({
  providers: [
    {
      provide: ENV,
      useValue: parseEnv(process.env),
    },
  ],
  exports: [ENV],
})
export class EnvModule {}
