import { useRouter } from 'expo-router';
import { ChevronRight, ReceiptText } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  formatMatchDate,
  formatMatchTime,
  formatMoney,
  formatShortDate,
} from '@kickoff/shared';
import {
  AppText,
  Card,
  Crest,
  EmptyState,
  ErrorState,
  PageScroll,
  Pill,
  PrimaryButton,
  Screen,
  ScreenHeader,
  Skeleton,
} from '@/components/ui';
import { useTenantDisplay } from '@/lib/display';
import { useTranslator } from '@/lib/i18n';
import { useMyOrders, type OrderSummary } from '@/lib/queries/tickets';
import { colors, radii } from '@/lib/theme';

export default function OrdersScreen() {
  const t = useTranslator();
  const router = useRouter();
  const orders = useMyOrders();
  const rows = orders.data ?? [];

  const open = (order: OrderSummary) => {
    const pass = order.tickets.find((ticket) => ticket.status === 'VALID');
    if (order.status === 'PAID' && pass) {
      router.push({ pathname: '/ticket/[id]', params: { id: pass.id } });
      return;
    }
    router.push({ pathname: '/checkout', params: { orderId: order.id } });
  };

  return (
    <Screen>
      <ScreenHeader title={t('Orders & receipts')} onBack={() => router.back()} />

      {orders.isLoading ? (
        <View style={styles.loading}>
          <Skeleton height={110} radius={radii.lg} />
          <Skeleton height={110} radius={radii.lg} style={{ marginTop: 12 }} />
        </View>
      ) : orders.isError ? (
        <View style={styles.loading}>
          <Card>
            <ErrorState
              title={t('Orders could not load')}
              description={orders.error instanceof Error ? orders.error.message : undefined}
              onRetry={() => void orders.refetch()}
            />
          </Card>
        </View>
      ) : rows.length === 0 ? (
        <View style={styles.loading}>
          <Card>
            <EmptyState
              title={t('No orders yet')}
              description={t('Your receipts and match passes will appear here after your first booking.')}
            />
            <PrimaryButton
              label={t('Browse fixtures')}
              onPress={() => router.replace('/')}
              style={styles.emptyButton}
            />
          </Card>
        </View>
      ) : (
        <PageScroll bottom={40}>
          <View style={styles.list}>
            {rows.map((order) => (
              <OrderCard key={order.id} order={order} onPress={() => open(order)} />
            ))}
          </View>
        </PageScroll>
      )}
    </Screen>
  );
}

function OrderCard({ order, onPress }: { order: OrderSummary; onPress: () => void }) {
  const t = useTranslator();
  const display = useTenantDisplay();
  const seats = order.tickets
    .map((ticket) => ticket.seatLabel ?? t('Seat'))
    .join(' · ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('Order')} ${order.orderNumber}`}
      style={({ pressed }) => [pressed && { opacity: 0.7 }]}>
      <Card style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.orderNo}>
            <ReceiptText size={14} color={colors.muted} />
            <AppText variant="caption" color={colors.muted}>
              {order.orderNumber}
            </AppText>
          </View>
          <Pill label={orderStatusLabel(order.status, t)} tone={orderStatusTone(order.status)} />
        </View>

        {order.opponent ? (
          <View style={styles.matchRow}>
            <Crest short={order.opponentShort ?? order.opponent.slice(0, 3).toUpperCase()} size={36} />
            <View style={styles.matchInfo}>
              <AppText variant="body" numberOfLines={1}>
                {order.opponent}
              </AppText>
              {order.kickOffAt ? (
                <AppText variant="caption" color={colors.muted}>
                  {formatMatchDate(order.kickOffAt, display)} ·{' '}
                  {formatMatchTime(order.kickOffAt, display)}
                </AppText>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={styles.cardBottom}>
          <View style={styles.cardMeta}>
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {order.tickets.length > 0
                ? `${seats} · ${order.tickets.length} ${
                    order.tickets.length === 1 ? t('ticket') : t('tickets')
                  }`
                : t('No seats attached')}
            </AppText>
            <AppText variant="caption" color={colors.muted}>
              {formatShortDate(order.createdAt, display)}
            </AppText>
          </View>
          <View style={styles.totalRow}>
            <AppText variant="body">{formatMoney(order.total, order.currency, display.locale)}</AppText>
            <ChevronRight size={17} color={colors.muted} />
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

function orderStatusLabel(
  status: OrderSummary['status'],
  t: (key: string) => string,
): string {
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

function orderStatusTone(status: OrderSummary['status']): 'green' | 'gold' | 'red' | 'muted' {
  if (status === 'PAID') return 'green';
  if (status === 'PENDING') return 'gold';
  if (status === 'REFUNDED' || status === 'PARTIALLY_REFUNDED') return 'red';
  return 'muted';
}

const styles = StyleSheet.create({
  loading: { paddingHorizontal: 20, paddingTop: 16 },
  emptyButton: { marginTop: 16 },
  list: { paddingHorizontal: 20, paddingTop: 16, gap: 12 },
  card: { padding: 16, gap: 12 },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  orderNo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  matchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  matchInfo: { flex: 1, gap: 2 },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 10,
  },
  cardMeta: { flex: 1, gap: 2 },
  totalRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
