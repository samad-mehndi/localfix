import { z } from "zod";

export const joinOrgSchema = z.object({ orgId: z.string().uuid() });
export type JoinOrgDto = z.infer<typeof joinOrgSchema>;
