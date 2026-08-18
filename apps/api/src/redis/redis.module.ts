import { Global, Inject, Module, OnModuleDestroy } from "@nestjs/common";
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
export class RedisModule implements OnModuleDestroy {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  // Without this the ioredis connection outlives the Nest app: fine for a
  // long-running server (the process just exits), but it leaves an open
  // handle that stalls `app.close()` in tests -- e.g. the Day 4 isolation
  // suite, which boots and tears down a real app per run.
  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }
}
