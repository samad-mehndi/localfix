import { z } from "zod";

export const registerSchema = z.object({
  email: z
    .string()
    .email()
    .trim()
    .toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  fullName: z.string().trim().min(1, "Full name is required").max(200),
});

export type RegisterDto = z.infer<typeof registerSchema>;
