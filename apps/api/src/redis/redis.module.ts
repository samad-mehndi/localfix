import { Global, Module } from "@nestjs/common";
import Redis from "ioredis";
import { Env } from "../config/env.schema";
import { ENV } from "../config/env.constants";
import { REDIS_CLIENT } from "./redis.constants";

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ENV],
      useFactory: (env: Env) => new Redis(env.REDIS_URL, { lazyConnect: false }),
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
