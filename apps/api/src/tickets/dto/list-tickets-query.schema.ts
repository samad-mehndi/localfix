import { TICKET_PRIORITIES, TICKET_STATUSES } from "@localfix/shared";
import { z } from "zod";

export const listTicketsQuerySchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  deviceId: z.string().uuid().optional(),
});

export type ListTicketsQueryDto = z.infer<typeof listTicketsQuerySchema>;
