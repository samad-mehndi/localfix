import "dotenv/config";
import "reflect-metadata";
import cookieParser from "cookie-parser";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { ENV } from "./config/env.constants";
import type { Env } from "./config/env.schema";
import { ProblemDetailsFilter } from "./common/filters/problem-details.filter";
import { RedisIoAdapter } from "./ws/redis-io.adapter";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const env = app.get<Env>(ENV);

  app.use(cookieParser());
  app.useGlobalFilters(new ProblemDetailsFilter());
  // credentials: true + an explicit origin (not "*") -- the refresh
  // cookie only makes it across the browser's CORS check this way.
  app.enableCors({ origin: env.WEB_ORIGIN, credentials: true });

  const redisIoAdapter = new RedisIoAdapter(app);
  await redisIoAdapter.connectToRedis();
  app.useWebSocketAdapter(redisIoAdapter);

  await app.listen(env.PORT);
  console.log(`LocalFix API listening on port ${env.PORT}`);
}

bootstrap();
