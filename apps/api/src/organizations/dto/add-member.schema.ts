import { ORG_ROLES } from "@localfix/shared";
import { z } from "zod";

// Membership is granted by email, not user id -- the platform admin adding
// someone to an org knows their email, not their internal uuid. The user
// must already have an account (no invite flow in v1).
export const addMemberSchema = z.object({
  email: z.string().email().trim().toLowerCase(),
  role: z.enum(ORG_ROLES).default("employee"),
});

export type AddMemberDto = z.infer<typeof addMemberSchema>;
