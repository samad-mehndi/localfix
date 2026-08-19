import { TICKET_PRIORITIES } from "@localfix/shared";
import { z } from "zod";

export const createTicketSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  description: z.string().trim().max(5000).optional(),
  deviceId: z.string().uuid().optional(),
  priority: z.enum(TICKET_PRIORITIES).default("medium"),
});

export type CreateTicketDto = z.infer<typeof createTicketSchema>;
