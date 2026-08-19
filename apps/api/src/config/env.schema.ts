import { z } from "zod";

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  // The web app's origin, for CORS. The refresh cookie is credentialed, so
  // this can't be a wildcard -- browsers reject Access-Control-Allow-Origin:
  // * combined with credentials.
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  // S3-compatible object storage for ticket attachments. MinIO locally,
  // real S3 in v1.1 -- same client code either way, only these change.
  S3_ENDPOINT: z.string().url(),
  S3_REGION: z.string().min(1).default("us-east-1"),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_BUCKET: z.string().min(1),
  // z.coerce.boolean() would treat the string "false" as truthy -- MinIO
  // needs path-style addressing (true), real S3 doesn't (false), so this
  // has to actually distinguish the two.
  S3_FORCE_PATH_STYLE: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(raw: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return result.data;
}
