import { useMutation, useQueryClient } from '@tanstack/react-query';
import { initStripe, useStripe } from '@stripe/stripe-react-native';
import { api } from './api';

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

const publishableKey = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY;

/**
 * Creates/reuses the club's PaymentIntent and presents PaymentSheet.
 *
 * The webhook is the source of truth for settlement; a successful sheet only
 * means Stripe accepted the payment method. Checkout keeps polling until the
 * order flips to PAID.
 */
export function usePayOrder() {
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (orderId: string): Promise<PayOrderResult> => {
      if (!publishableKey) {
        throw new Error('Stripe is not configured for this build.');
      }

      const intent = await api.post<PaymentIntentResponse>('create-payment-intent', {
        orderId,
      });

      await initStripe({
        publishableKey,
        stripeAccountId: intent.stripeAccountId,
        urlScheme: 'kickoff',
      });

      const { error: initError } = await initPaymentSheet({
        merchantDisplayName: 'KickOff',
        paymentIntentClientSecret: intent.clientSecret,
        returnURL: 'kickoff://stripe-redirect',
        allowsDelayedPaymentMethods: false,
      });

      if (initError) {
        throw new Error(initError.message);
      }

      const { error } = await presentPaymentSheet();

      if (error) {
        if (error.code === 'Canceled') {
          return { status: 'canceled', paymentIntentId: intent.paymentIntentId };
        }
        throw new Error(error.message);
      }

      return { status: 'succeeded', paymentIntentId: intent.paymentIntentId };
    },
    onSuccess: (result, orderId) => {
      if (result.status === 'succeeded') {
        void queryClient.invalidateQueries({ queryKey: ['my-order', orderId] });
      }
    },
  });
}
