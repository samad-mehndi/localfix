import { randomUUID } from "node:crypto";
import { Inject, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  NotFound,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import type { S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ENV } from "../config/env.constants";
import type { Env } from "../config/env.schema";
import { S3_CLIENT } from "./s3.constants";

const PRESIGNED_UPLOAD_TTL_SECONDS = 5 * 60;
const PRESIGNED_DOWNLOAD_TTL_SECONDS = 5 * 60;

export interface UploadedObjectInfo {
  sizeBytes: number;
  contentType: string;
}

@Injectable()
export class S3Service implements OnModuleInit {
  private readonly logger = new Logger(S3Service.name);

  constructor(
    @Inject(S3_CLIENT) private readonly client: S3Client,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // MinIO doesn't auto-create buckets (real S3 wouldn't need this --
  // buckets are provisioned out of band). Safe to run on every boot.
  async onModuleInit(): Promise<void> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.env.S3_BUCKET }));
    } catch {
      await this.client.send(new CreateBucketCommand({ Bucket: this.env.S3_BUCKET }));
      this.logger.log(`Created bucket "${this.env.S3_BUCKET}"`);
    }
  }

  buildAttachmentKey(ticketId: string, fileName: string): string {
    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    return `tickets/${ticketId}/${randomUUID()}-${safeName}`;
  }

  // @aws-sdk/s3-request-presigner hard-codes content-type as unsignable
  // for S3 presigned URLs (proxies/browsers routinely rewrite it, so AWS
  // never lets it be part of the signature) -- there is no client-facing
  // input here to "lock in" at presign time. What the client's PUT
  // actually sends is authoritative, and headObject() below reads it back
  // from storage rather than trusting either request.
  async createPresignedUploadUrl(key: string): Promise<string> {
    const command = new PutObjectCommand({ Bucket: this.env.S3_BUCKET, Key: key });
    return getSignedUrl(this.client, command, { expiresIn: PRESIGNED_UPLOAD_TTL_SECONDS });
  }

  async createPresignedDownloadUrl(key: string): Promise<string> {
    const command = new GetObjectCommand({ Bucket: this.env.S3_BUCKET, Key: key });
    return getSignedUrl(this.client, command, { expiresIn: PRESIGNED_DOWNLOAD_TTL_SECONDS });
  }

  // Confirm step reads the object's REAL size/content-type back from
  // storage instead of trusting whatever the client resubmits, and this
  // call itself verifies the upload actually happened.
  async headObject(key: string): Promise<UploadedObjectInfo | null> {
    try {
      const result = await this.client.send(new HeadObjectCommand({ Bucket: this.env.S3_BUCKET, Key: key }));
      return {
        sizeBytes: result.ContentLength ?? 0,
        contentType: result.ContentType ?? "application/octet-stream",
      };
    } catch (error) {
      const httpStatusCode = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
      if (error instanceof NotFound || httpStatusCode === 404) {
        return null;
      }
      throw error;
    }
  }
}
