import { useMutation } from '@tanstack/react-query';

export interface PaymentIntentResponse {
  paymentIntentId: string;
  clientSecret: string;
  stripeAccountId: string;
  amount: number;
  currency: string;
  applicationFee: number;
  orderNumber: string;
  expiresAt: string;
}

export interface PayOrderResult {
  status: 'succeeded' | 'canceled';
  paymentIntentId: string;
}

/**
 * Web fallback. Stripe PaymentSheet is native-only; the checkout screen shows
 * the card step as a device-only action instead.
 */
export function usePayOrder() {
  return useMutation({
    mutationFn: async (_orderId: string): Promise<PayOrderResult> => {
      throw new Error('Card payment is available in the KickOff mobile app.');
    },
  });
}
