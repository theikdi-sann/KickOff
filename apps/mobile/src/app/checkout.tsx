import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckCircle2, Clock3, Ticket as TicketIcon, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { formatMoney } from '@kickoff/shared';
import {
  AppText,
  Card,
  Divider,
  ErrorState,
  GhostButton,
  PageScroll,
  Pill,
  PrimaryButton,
  Screen,
  ScreenHeader,
  Skeleton,
} from '@/components/ui';
import { useTenantDisplay } from '@/lib/display';
import { useTranslator } from '@/lib/i18n';
import { usePayOrder } from '@/lib/payments';
import { useCancelMyOrder, useMyOrder, type MyOrder } from '@/lib/queries/sales';
import { colors, radii, shadow } from '@/lib/theme';

export default function CheckoutScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const router = useRouter();
  const t = useTranslator();
  const display = useTenantDisplay();
  const order = useMyOrder(orderId);
  const cancelOrder = useCancelMyOrder();
  const payOrder = usePayOrder();

  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const data = order.data;
  const isPending = data?.status === 'PENDING';
  const isWeb = Platform.OS === 'web';
  const stripeConfigured = Boolean(process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY);

  const payNow = () => {
    if (!data) return;
    setPaymentError(null);
    payOrder.mutate(data.id, {
      onSuccess: (result) => {
        if (result.status === 'succeeded') {
          setConfirming(true);
          void order.refetch();
        }
      },
      onError: (error) => {
        setPaymentError(
          error instanceof Error ? error.message : t('Could not start the payment.'),
        );
      },
    });
  };

  const goHome = () => router.replace('/');
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const cancel = () => {
    if (!data) return;
    cancelOrder.mutate(data.id, {
      onSuccess: () => {
        if (router.canGoBack()) router.back();
        else router.replace('/');
      },
    });
  };

  return (
    <Screen>
      <ScreenHeader
        title={t('Your order')}
        subtitle={data?.orderNumber}
        onBack={goBack}
        right={
          data ? (
            <Pill
              label={statusLabel(data.status, t)}
              tone={
                data.status === 'PAID'
                  ? 'green'
                  : data.status === 'PENDING'
                    ? 'gold'
                    : 'muted'
              }
            />
          ) : undefined
        }
      />

      {order.isLoading ? (
        <View style={styles.loading}>
          <Skeleton height={120} radius={radii.lg} />
          <Skeleton height={180} radius={radii.lg} style={{ marginTop: 16 }} />
        </View>
      ) : order.isError ? (
        <View style={styles.loading}>
          <Card>
            <ErrorState
              title={t('This order could not load')}
              description={order.error instanceof Error ? order.error.message : undefined}
              onRetry={() => void order.refetch()}
            />
          </Card>
        </View>
      ) : !data ? (
        <View style={styles.loading}>
          <Card>
            <ErrorState
              title={t('This order does not exist')}
              description={t('It may have expired or belong to another account.')}
            />
          </Card>
        </View>
      ) : (
        <PageScroll bottom={32}>
          {data.status === 'PAID' ? (
            <PaidState
              order={data}
              onDone={goHome}
              onViewPass={(ticketId) =>
                router.push({ pathname: '/ticket/[id]', params: { id: ticketId } })
              }
            />
          ) : (
            <PendingState order={data} />
          )}

          <Card style={styles.ticketsCard}>
            <View style={styles.cardTitleRow}>
              <TicketIcon size={16} color={colors.primary} />
              <AppText variant="h3">{t('Tickets')}</AppText>
            </View>
            <Divider />
            {data.tickets.length === 0 ? (
              <AppText variant="small" color={colors.muted}>
                {t('No seats are attached to this order.')}
              </AppText>
            ) : (
              data.tickets.map((ticket, index) => (
                <View
                  key={ticket.id}
                  style={[styles.ticketRow, index < data.tickets.length - 1 && styles.ticketDivider]}>
                  <View style={styles.ticketSeat}>
                    <AppText variant="body">
                      {ticket.seatLabel ?? t('Seat')} · {ticket.rowLabel ?? '—'}
                    </AppText>
                    <AppText variant="caption" color={colors.muted}>
                      {ticket.status}
                    </AppText>
                  </View>
                  <AppText variant="small">
                    {formatMoney(ticket.price, data.currency, display.locale)}
                  </AppText>
                </View>
              ))
            )}
          </Card>

          <Card style={styles.summaryCard}>
            <SummaryRow
              label={`${data.tickets.length} ${
                data.tickets.length === 1 ? t('ticket') : t('tickets')
              }`}
              value={formatMoney(data.subtotal, data.currency, display.locale)}
            />
            <SummaryRow
              label={t('Total')}
              value={formatMoney(data.total, data.currency, display.locale)}
              strong
            />
          </Card>

          {isPending ? (
            <View style={styles.actions}>
              <PrimaryButton
                label={
                  confirming
                    ? t('Confirming payment…')
                    : `${t('Pay')} ${formatMoney(data.total, data.currency, display.locale)}`
                }
                onPress={payNow}
                loading={payOrder.isPending || confirming}
                disabled={isWeb || !stripeConfigured || confirming}
              />
              <AppText variant="caption" color={colors.muted} style={styles.deferredNote}>
                {confirming
                  ? t('Payment received — confirming with the club. This usually takes a few seconds.')
                  : isWeb
                    ? t('Card payment is available in the KickOff mobile app. Your seats stay held until the timer runs out.')
                    : !stripeConfigured
                      ? t('Payment is not configured for this build.')
                      : t('Secure payment by Stripe. Your seats stay held until the timer runs out.')}
              </AppText>
              {paymentError ? (
                <AppText variant="small" color={colors.status.red.fg} style={styles.errorText}>
                  {paymentError}
                </AppText>
              ) : null}
              {!payOrder.isPending && !confirming ? (
                <GhostButton
                  label={cancelOrder.isPending ? t('Cancelling…') : t('Cancel hold')}
                  onPress={cancel}
                  icon={<X size={16} color={colors.muted} />}
                />
              ) : null}
              {cancelOrder.isError ? (
                <AppText variant="small" color={colors.status.red.fg} style={styles.errorText}>
                  {cancelOrder.error instanceof Error
                    ? cancelOrder.error.message
                    : t('Could not cancel this hold.')}
                </AppText>
              ) : null}
            </View>
          ) : null}

          {data.status === 'EXPIRED' || data.status === 'CANCELLED' ? (
            <View style={styles.actions}>
              <PrimaryButton label={t('Choose seats again')} onPress={goHome} />
            </View>
          ) : null}
        </PageScroll>
      )}
    </Screen>
  );
}

function PendingState({ order }: { order: MyOrder }) {
  const t = useTranslator();
  const remaining = useCountdown(order.expiresAt);
  const expired = remaining <= 0;

  return (
    <Card dark style={styles.statusCard}>
      <View style={styles.statusTop}>
        <Clock3 size={22} color={colors.accent} />
        <Pill label={expired ? t('EXPIRED') : t('HELD')} tone={expired ? 'red' : 'gold'} />
      </View>
      <AppText variant="h2" color="#FFFFFF" style={styles.statusTitle}>
        {expired ? t('Your hold has expired') : t('Seats reserved for you')}
      </AppText>
      <AppText variant="small" color={colors.nightMuted}>
        {expired
          ? t('The time to pay ran out. Choose seats again to start a new hold.')
          : t('Complete payment before the countdown ends or your seats are released.')}
      </AppText>
      <View style={styles.countdown}>
        <AppText variant="display" color="#FFFFFF">
          {formatCountdown(remaining)}
        </AppText>
        <AppText variant="caption" color={colors.nightMuted} style={styles.countdownLabel}>
          {t('TIME LEFT TO PAY')}
        </AppText>
      </View>
    </Card>
  );
}

function PaidState({
  order,
  onDone,
  onViewPass,
}: {
  order: MyOrder;
  onDone: () => void;
  onViewPass: (ticketId: string) => void;
}) {
  const t = useTranslator();
  const display = useTenantDisplay();
  const pass = order.tickets.find((ticket) => ticket.status === 'VALID');

  return (
    <Card style={[styles.statusCard, styles.paidCard]}>
      <View style={styles.statusTop}>
        <CheckCircle2 size={24} color={colors.status.green.fg} />
        <Pill label={t('PAID')} tone="green" />
      </View>
      <AppText variant="h2" style={styles.statusTitle}>
        {t('Order confirmed')}
      </AppText>
      <AppText variant="small" color={colors.muted}>
        {t('Your tickets are ready. Show the QR code at the gate on match day.')}
      </AppText>
      <AppText variant="h3" style={styles.paidTotal}>
        {formatMoney(order.total, order.currency, display.locale)}
      </AppText>
      {pass ? (
        <PrimaryButton
          label={t('View your pass')}
          onPress={() => onViewPass(pass.id)}
          style={styles.paidAction}
        />
      ) : null}
      <PrimaryButton label={t('Back to fixtures')} tone="dark" onPress={onDone} />
    </Card>
  );
}

function SummaryRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View style={styles.summaryRow}>
      <AppText variant={strong ? 'body' : 'small'} color={strong ? colors.text : colors.muted}>
        {label}
      </AppText>
      <AppText variant={strong ? 'body' : 'small'} style={strong ? styles.summaryStrong : undefined}>
        {value}
      </AppText>
    </View>
  );
}

/** Seconds until `iso`, ticking once a second; clamped at zero. */
function useCountdown(iso: string): number {
  const compute = () => Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000));
  const [remaining, setRemaining] = useState(compute);

  useEffect(() => {
    const timer = setInterval(() => setRemaining(compute()), 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `compute` closes over `iso`
  }, [iso]);

  return remaining;
}

function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function statusLabel(status: MyOrder['status'], t: (key: string) => string): string {
  switch (status) {
    case 'PENDING':
      return t('HELD');
    case 'PAID':
      return t('PAID');
    case 'EXPIRED':
      return t('EXPIRED');
    case 'CANCELLED':
      return t('CANCELLED');
    case 'REFUNDED':
      return t('REFUNDED');
    case 'PARTIALLY_REFUNDED':
      return t('PARTIALLY REFUNDED');
  }
}

const styles = StyleSheet.create({
  loading: { paddingHorizontal: 20, paddingTop: 16 },
  statusCard: {
    marginHorizontal: 20,
    marginTop: 12,
    padding: 20,
    borderRadius: radii.xl,
    gap: 8,
    ...shadow,
  },
  paidCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.line },
  statusTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusTitle: { marginTop: 6 },
  countdown: { marginTop: 14, alignItems: 'flex-start' },
  countdownLabel: { fontSize: 9, letterSpacing: 1.4, marginTop: 2 },
  paidTotal: { marginTop: 8, marginBottom: 12 },
  paidAction: { marginBottom: 10 },
  ticketsCard: { marginHorizontal: 20, marginTop: 16, padding: 16 },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  ticketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  ticketDivider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  ticketSeat: { gap: 2 },
  summaryCard: { marginHorizontal: 20, marginTop: 12, padding: 16, gap: 10 },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryStrong: { fontFamily: 'Inter_700Bold' },
  actions: { marginHorizontal: 20, marginTop: 18, gap: 10 },
  deferredNote: { textAlign: 'center', lineHeight: 17 },
  errorText: { textAlign: 'center' },
});
