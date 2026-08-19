import { TICKET_STATUSES } from "@localfix/shared";
import { z } from "zod";

export const updateTicketStatusSchema = z.object({
  status: z.enum(TICKET_STATUSES),
});

export type UpdateTicketStatusDto = z.infer<typeof updateTicketStatusSchema>;
