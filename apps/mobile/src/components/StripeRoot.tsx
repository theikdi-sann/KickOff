import type { ReactElement } from 'react';

/**
 * Web/no-native fallback. PaymentSheet is a native module, so web renders the
 * app without a Stripe provider and checkout explains that payment happens on
 * the mobile build.
 */
export function StripeRoot({ children }: { children: ReactElement }) {
  return children;
}
