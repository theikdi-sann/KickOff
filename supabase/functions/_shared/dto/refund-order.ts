import { z } from 'zod';

export const RefundOrderInputSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().trim().max(500).optional(),
});

export type RefundOrderInput = z.infer<typeof RefundOrderInputSchema>;
