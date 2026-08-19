import { z } from "zod";

export const addCommentSchema = z.object({
  text: z.string().trim().min(1, "Comment text is required").max(5000),
});

export type AddCommentDto = z.infer<typeof addCommentSchema>;
