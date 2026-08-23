import { TICKET_PRIORITIES } from "@localfix/shared";
import { z } from "zod";

export const upsertAlertRuleSchema = z.object({
  threshold: z.number().finite(),
  sustainedS: z.number().int().min(0).max(24 * 60 * 60),
  priority: z.enum(TICKET_PRIORITIES),
  cooldownS: z.number().int().min(0).max(24 * 60 * 60),
  isEnabled: z.boolean(),
});

export type UpsertAlertRuleDto = z.infer<typeof upsertAlertRuleSchema>;
