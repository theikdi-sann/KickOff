import { z } from 'zod';

export const ConnectOnboardInputSchema = z.object({
  tenantId: z.string().uuid(),
});

export type ConnectOnboardInput = z.infer<typeof ConnectOnboardInputSchema>;
