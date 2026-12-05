import { z } from 'zod';

export const CreateVenueInputSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID'),
  name: z.string().trim().min(2, 'Venue name must be at least 2 characters').max(100),
  address: z.string().trim().max(255).optional(),
  city: z.string().trim().max(100).optional(),
  capacity: z.coerce.number().int().positive('Capacity must be greater than 0'),
  isHome: z.boolean().default(false),
  isDefault: z.boolean().default(false),
});

export type CreateVenueInput = z.infer<typeof CreateVenueInputSchema>;

export const CreateZoneInputSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID'),
  venueId: z.string().uuid('Invalid venue ID'),
  name: z.string().trim().min(1, 'Zone name is required').max(80),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Zone code is required')
    .max(20),
  zoneType: z.enum(['SEATED', 'GENERAL_ADMISSION']),
  capacity: z.coerce.number().int().positive('Capacity must be greater than 0'),
});

export type CreateZoneInput = z.infer<typeof CreateZoneInputSchema>;

export const CreateGateInputSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID'),
  zoneId: z.string().uuid('Invalid zone ID'),
  name: z.string().trim().min(1, 'Gate name is required').max(80),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Gate code is required')
    .max(20),
});

export type CreateGateInput = z.infer<typeof CreateGateInputSchema>;