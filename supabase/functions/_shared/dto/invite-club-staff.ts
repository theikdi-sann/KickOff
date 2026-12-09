import { z } from 'zod';

export const InviteClubStaffInputSchema = z.object({
  tenantId: z.string().uuid(),
  email: z.string().trim().toLowerCase().email(),
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(6).max(30),
  roleIds: z.array(z.string().uuid()).min(1, 'At least one role is required'),
});

export type InviteClubStaffInput = z.infer<typeof InviteClubStaffInputSchema>;

export const InviteClubStaffResponseSchema = z.object({
  staffId: z.string().uuid(),
  profileId: z.string().uuid(),
  invitedNewUser: z.boolean(),
  setupLink: z.string().nullable(),
});

export type InviteClubStaffResponse = z.infer<typeof InviteClubStaffResponseSchema>;