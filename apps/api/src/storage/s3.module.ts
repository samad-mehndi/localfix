import { Global, Module } from "@nestjs/common";
import { S3Client } from "@aws-sdk/client-s3";
import { ENV } from "../config/env.constants";
import type { Env } from "../config/env.schema";
import { S3_CLIENT } from "./s3.constants";
import { S3Service } from "./s3.service";

@Global()
@Module({
  providers: [
    {
      provide: S3_CLIENT,
      inject: [ENV],
      useFactory: (env: Env) =>
        new S3Client({
          endpoint: env.S3_ENDPOINT,
          region: env.S3_REGION,
          forcePathStyle: env.S3_FORCE_PATH_STYLE,
          credentials: {
            accessKeyId: env.S3_ACCESS_KEY_ID,
            secretAccessKey: env.S3_SECRET_ACCESS_KEY,
          },
        }),
    },
    S3Service,
  ],
  exports: [S3Service],
})
export class S3Module {}
