import { z } from "zod";
import { SLUG_PATTERN } from "../slug.util";

export const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(200).optional(),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .max(100)
      .regex(SLUG_PATTERN, "Slug must be lowercase letters, numbers, and hyphens")
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: "At least one field must be provided" });

export type UpdateOrganizationDto = z.infer<typeof updateOrganizationSchema>;
