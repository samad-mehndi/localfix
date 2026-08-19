import { z } from "zod";

// null unassigns; a uuid assigns (or reassigns) to that technician.
export const assignTicketSchema = z.object({
  technicianId: z.string().uuid().nullable(),
});

export type AssignTicketDto = z.infer<typeof assignTicketSchema>;
