import { z } from "zod";
import { MAX_ATTACHMENT_SIZE_BYTES } from "../attachment.constants";

// mimeType is deliberately not accepted here -- S3 presigned URLs can't
// sign (enforce) Content-Type (see S3Service.createPresignedUploadUrl),
// so there's nothing meaningful to do with a client-declared value at
// this step. The real mimeType is read back from storage on confirm.
export const presignAttachmentSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  sizeBytes: z.number().int().positive().max(MAX_ATTACHMENT_SIZE_BYTES, "File is too large"),
});

export type PresignAttachmentDto = z.infer<typeof presignAttachmentSchema>;
