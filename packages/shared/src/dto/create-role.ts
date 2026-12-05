import { z } from 'zod';

export const CreateClubRoleInputSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID'),
  name: z
    .string()
    .trim()
    .min(2, 'Role name must be at least 2 characters')
    .max(50, 'Role name must be at most 50 characters'),
  capabilityCodes: z
    .array(z.string().min(1))
    .min(1, 'Select at least one capability'),
});

export type CreateClubRoleInput = z.infer<typeof CreateClubRoleInputSchema>;