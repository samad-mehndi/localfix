import { z } from "zod";

// sizeBytes/mimeType are deliberately NOT re-accepted here -- confirm
// reads the real values back from storage instead of trusting the client
// a second time. See S3Service.headObject.
export const confirmAttachmentSchema = z.object({
  s3Key: z.string().trim().min(1),
  fileName: z.string().trim().min(1).max(255),
});

export type ConfirmAttachmentDto = z.infer<typeof confirmAttachmentSchema>;
