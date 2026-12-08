import { z } from 'zod';

export const CreatePaymentIntentInputSchema = z.object({
  orderId: z.string().uuid(),
});

export type CreatePaymentIntentInput = z.infer<typeof CreatePaymentIntentInputSchema>;
