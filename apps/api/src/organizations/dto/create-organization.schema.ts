import { z } from "zod";
import { SLUG_PATTERN } from "../slug.util";

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  // Derived from name when omitted -- see OrganizationsService.create.
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .max(100)
    .regex(SLUG_PATTERN, "Slug must be lowercase letters, numbers, and hyphens")
    .optional(),
});

export type CreateOrganizationDto = z.infer<typeof createOrganizationSchema>;
