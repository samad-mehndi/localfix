import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email().trim().toLowerCase(),
  password: z.string().min(1, "Password is required").max(128),
});

export type LoginDto = z.infer<typeof loginSchema>;
