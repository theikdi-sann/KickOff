import { z } from 'zod';

export const RegisterDeviceInputSchema = z
  .object({
    slug: z.string().min(1).max(80).optional(),
    tenantId: z.string().uuid().optional(),
    expoPushToken: z
      .string()
      .min(20)
      .max(200)
      .regex(/^(Exponent|Expo)PushToken\[[^\]]+\]$/, 'Not an Expo push token'),
    platform: z.enum(['android', 'ios']),
    locale: z.enum(['en', 'th']).default('en'),
    appVersion: z.string().max(40).optional(),
  })
  .refine((value) => Boolean(value.slug || value.tenantId), {
    message: 'slug or tenantId is required',
  });

export type RegisterDeviceInput = z.infer<typeof RegisterDeviceInputSchema>;

export const SendPushInputSchema = z.object({
  tenantId: z.string().uuid(),
  audience: z.enum(['FAN', 'STAFF', 'ALL']).default('FAN'),
  titleEn: z.string().min(1).max(120),
  titleTh: z.string().min(1).max(120),
  bodyEn: z.string().min(1).max(500),
  bodyTh: z.string().min(1).max(500),
  data: z.record(z.string(), z.unknown()).optional(),
});

export type SendPushInput = z.infer<typeof SendPushInputSchema>;
