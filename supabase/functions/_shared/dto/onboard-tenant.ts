import { z } from 'zod';

export const OnboardTenantInputSchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens'),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code (e.g. THB, USD, GBP)'),
  locale: z.string().trim().min(2).max(20).default('en-US'),
  timezone: z.string().trim().min(2).max(60).default('Asia/Bangkok'),
  contactEmail: z.string().trim().email().optional(),
  applicationFeeBps: z.number().int().min(0).max(10000).default(0),

  ownerEmail: z.string().trim().toLowerCase().email(),
  ownerFullName: z.string().trim().min(2).max(100),
  ownerPhone: z.string().trim().min(6).max(30),
});

export type OnboardTenantInput = z.infer<typeof OnboardTenantInputSchema>;

export const OnboardTenantResponseSchema = z.object({
  tenantId: z.string().uuid(),
  slug: z.string(),
  ownerProfileId: z.string().uuid(),
  ownerStaffId: z.string().uuid(),
  ownerRoleId: z.string().uuid(),
  invitedNewUser: z.boolean(),
  ownerSetupLink: z.string().nullable(),
});

export type OnboardTenantResponse = z.infer<typeof OnboardTenantResponseSchema>;