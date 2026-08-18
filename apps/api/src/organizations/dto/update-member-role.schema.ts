import { ORG_ROLES } from "@localfix/shared";
import { z } from "zod";

export const updateMemberRoleSchema = z.object({
  role: z.enum(ORG_ROLES),
});

export type UpdateMemberRoleDto = z.infer<typeof updateMemberRoleSchema>;
