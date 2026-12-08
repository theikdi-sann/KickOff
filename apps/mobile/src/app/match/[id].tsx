import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarDays, Clock, MapPin } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  formatMatchDate,
  formatMatchTime,
  formatMoney,
  type ClubDisplay,
} from '@kickoff/shared';
import {
  AppText,
  Card,
  Crest,
  Divider,
  ErrorState,
  PageScroll,
  Pill,
  PrimaryButton,
  Screen,
  ScreenHeader,
  Skeleton,
} from '@/components/ui';
import { useClub, useTenantDisplay } from '@/lib/display';
import { useTranslator } from '@/lib/i18n';
import {
  newIdempotencyKey,
  useCreateOrder,
  useMatchSales,
  type MatchSalesSeat,
  type MatchSalesZone,
} from '@/lib/queries/sales';
import { colors, radii, shadow } from '@/lib/theme';

const MAX_SEATS = 6;

export default function MatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const t = useTranslator();
  const display = useTenantDisplay();
  const club = useClub();
  const insets = useSafeAreaInsets();

  const sales = useMatchSales(club.data?.id, id);
  const createOrder = useCreateOrder(club.data?.id);

  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const idempotencyRef = useRef<string | null>(null);

  const seatsByZone = useMemo(() => {
    const byZone = new Map<string, Map<string, MatchSalesSeat[]>>();
    for (const seat of sales.data?.seats ?? []) {
      let rows = byZone.get(seat.zoneId);
      if (!rows) {
        rows = new Map<string, MatchSalesSeat[]>();
        byZone.set(seat.zoneId, rows);
      }
      const row = rows.get(seat.rowLabel) ?? [];
      row.push(seat);
      rows.set(seat.rowLabel, row);
    }
    return byZone;
  }, [sales.data]);

  const selectedSeats = useMemo(
    () => (sales.data?.seats ?? []).filter((seat) => selected.includes(seat.id)),
    [sales.data, selected],
  );
  const subtotal = selectedSeats.reduce((sum, seat) => sum + seat.price, 0);
  const canSell = sales.data?.match.salesState === 'OPEN';

  const toggleSeat = (seat: MatchSalesSeat) => {
    if (seat.status !== 'AVAILABLE' || !canSell) return;
    setError(null);
    idempotencyRef.current = null;
    setSelected((current) => {
      if (current.includes(seat.id)) {
        return current.filter((value) => value !== seat.id);
      }
      if (current.length >= MAX_SEATS) {
        setError(t('You can book up to 6 seats at once.'));
        return current;
      }
      return [...current, seat.id];
    });
  };

  const holdSeats = () => {
    if (!id || selected.length === 0) return;
    setError(null);
    const idempotencyKey = (idempotencyRef.current ??= newIdempotencyKey());
    createOrder.mutate(
      { matchId: id, seatIds: selected, idempotencyKey },
      {
        onSuccess: (result) => {
          setSelected([]);
          idempotencyRef.current = null;
          router.push({ pathname: '/checkout', params: { orderId: result.order_id } });
        },
        onError: (mutationError) => {
          setError(mutationError instanceof Error ? mutationError.message : t('Could not hold seats.'));
        },
      },
    );
  };

  const match = sales.data?.match;

  return (
    <Screen>
      <ScreenHeader
        title={match?.opponentShort ?? t('Match')}
        subtitle={match ? `${match.competition} · ${match.season}` : undefined}
        onBack={() => router.back()}
      />

      {sales.isLoading ? (
        <View style={styles.loading}>
          <Skeleton height={120} radius={radii.lg} />
          <Skeleton height={220} radius={radii.lg} style={{ marginTop: 16 }} />
        </View>
      ) : sales.isError || !sales.data || !match ? (
        <View style={styles.loading}>
          <Card>
            <ErrorState
              title={t('This fixture is unavailable')}
              description={sales.error instanceof Error ? sales.error.message : undefined}
              onRetry={() => void sales.refetch()}
            />
          </Card>
        </View>
      ) : (
        <>
          <PageScroll bottom={selected.length > 0 ? 150 : 32}>
            <View style={styles.matchHero}>
              <View style={styles.heroRow}>
                <Crest short={match.opponentShort} size={54} />
                <View style={styles.heroInfo}>
                  <AppText variant="caption" color={colors.muted}>
                    {t('HOME FIXTURE')}
                  </AppText>
                  <AppText variant="h2" numberOfLines={1}>
                    {match.opponent}
                  </AppText>
                </View>
                <Pill
                  label={
                    match.salesState === 'OPEN'
                      ? t('ON SALE')
                      : match.salesState === 'UPCOMING'
                        ? t('SOON')
                        : t('CLOSED')
                  }
                  tone={match.salesState === 'OPEN' ? 'green' : 'muted'}
                />
              </View>

              <View style={styles.metaList}>
                <MetaRow
                  icon={<CalendarDays size={15} color={colors.muted} />}
                  text={formatMatchDate(match.kickOffAt, display)}
                />
                <MetaRow
                  icon={<Clock size={15} color={colors.muted} />}
                  text={formatMatchTime(match.kickOffAt, display)}
                />
                <MetaRow
                  icon={<MapPin size={15} color={colors.muted} />}
                  text={`${match.venueName}, ${match.venueCity}`}
                />
              </View>
            </View>

            <View style={styles.section}>
              <AppText variant="h3">{t('Choose your seats')}</AppText>
              <AppText variant="small" color={colors.muted} style={styles.sectionHint}>
                {t('Prices are set by the club. You can hold up to 6 seats for 15 minutes.')}
              </AppText>
            </View>

            {!canSell ? (
              <Card style={styles.closedCard}>
                <AppText variant="small" color={colors.muted}>
                  {match.salesState === 'UPCOMING'
                    ? t('Ticket sales for this fixture have not opened yet.')
                    : t('Ticket sales for this fixture are closed.')}
                </AppText>
              </Card>
            ) : null}

            {(sales.data.zones ?? []).map((zone) => (
              <ZoneSection
                key={zone.id}
                zone={zone}
                rows={seatsByZone.get(zone.id)}
                selected={selected}
                disabled={!canSell}
                display={display}
                onSeatPress={toggleSeat}
              />
            ))}

            <Legend />
          </PageScroll>

          {selected.length > 0 ? (
            <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
              {error ? (
                <AppText variant="small" color={colors.status.red.fg} style={styles.errorText}>
                  {error}
                </AppText>
              ) : null}
              <View style={styles.bottomRow}>
                <View>
                  <AppText variant="caption" color={colors.muted}>
                    {selected.length} {selected.length === 1 ? t('seat') : t('seats')}
                  </AppText>
                  <AppText variant="h3">
                    {formatMoney(subtotal, sales.data.currency, display.locale)}
                  </AppText>
                </View>
                <PrimaryButton
                  label={t('Hold seats')}
                  loading={createOrder.isPending}
                  onPress={holdSeats}
                  style={styles.holdButton}
                />
              </View>
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

function ZoneSection({
  zone,
  rows,
  selected,
  disabled,
  display,
  onSeatPress,
}: {
  zone: MatchSalesZone;
  rows: Map<string, MatchSalesSeat[]> | undefined;
  selected: string[];
  disabled: boolean;
  display: ClubDisplay;
  onSeatPress: (seat: MatchSalesSeat) => void;
}) {
  const t = useTranslator();

  return (
    <Card style={styles.zoneCard}>
      <View style={styles.zoneHeader}>
        <View>
          <AppText variant="h3">{zone.name}</AppText>
          <AppText variant="caption" color={colors.muted}>
            {zone.seatsAvailable}/{zone.seatsTotal} {t('available')}
          </AppText>
        </View>
        <AppText variant="body">
          {formatMoney(zone.price, display.currency, display.locale)}
        </AppText>
      </View>

      <Divider />

      <View style={styles.rowsWrap}>
        {rows ? (
          [...rows.entries()].map(([rowLabel, seats]) => (
            <View key={rowLabel} style={styles.row}>
              <AppText variant="caption" color={colors.muted} style={styles.rowLabel}>
                {rowLabel}
              </AppText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.rowSeats}>
                {seats.map((seat) => {
                  const isSelected = selected.includes(seat.id);
                  const isAvailable = seat.status === 'AVAILABLE';
                  return (
                    <Pressable
                      key={seat.id}
                      onPress={() => onSeatPress(seat)}
                      disabled={disabled || !isAvailable}
                      accessibilityRole="button"
                      accessibilityLabel={`${seat.seatLabel} ${
                        isSelected ? 'selected' : seat.status.toLowerCase()
                      }`}
                      style={[
                        styles.seat,
                        !isAvailable && styles.seatUnavailable,
                        seat.status === 'HELD' && styles.seatHeld,
                        isSelected && styles.seatSelected,
                      ]}>
                      <AppText
                        variant="caption"
                        color={isSelected ? '#FFFFFF' : isAvailable ? colors.text : colors.muted}
                        style={styles.seatText}>
                        {seat.seatNumber}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ))
        ) : (
          <AppText variant="small" color={colors.muted}>
            {t('No seats in this zone.')}
          </AppText>
        )}
      </View>
    </Card>
  );
}

function Legend() {
  const t = useTranslator();
  return (
    <View style={styles.legend}>
      <LegendDot style={styles.legendAvailable} label={t('Available')} />
      <LegendDot style={styles.legendSelected} label={t('Selected')} />
      <LegendDot style={styles.legendHeld} label={t('Held')} />
      <LegendDot style={styles.legendSold} label={t('Sold')} />
    </View>
  );
}

function LegendDot({ style, label }: { style: object; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, style]} />
      <AppText variant="caption" color={colors.muted}>
        {label}
      </AppText>
    </View>
  );
}

function MetaRow({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <View style={styles.metaRow}>
      {icon}
      <AppText variant="small" color={colors.muted} numberOfLines={1}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { paddingHorizontal: 20, paddingTop: 16 },
  matchHero: {
    marginHorizontal: 20,
    marginTop: 8,
    padding: 16,
    borderRadius: radii.lg,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.line,
    ...shadow,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroInfo: { flex: 1, gap: 2 },
  metaList: { marginTop: 16, gap: 8 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  section: { marginHorizontal: 20, marginTop: 24 },
  sectionHint: { marginTop: 4 },
  closedCard: { marginHorizontal: 20, marginTop: 12 },
  zoneCard: { marginHorizontal: 20, marginTop: 16, padding: 16 },
  zoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  rowsWrap: { marginTop: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowLabel: { width: 18, textAlign: 'center' },
  rowSeats: { gap: 6, paddingRight: 8 },
  seat: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatUnavailable: { backgroundColor: colors.surfaceAlt, borderColor: colors.surfaceAlt },
  seatHeld: { backgroundColor: colors.softGold, borderColor: colors.status.gold.border },
  seatSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  seatText: { fontSize: 10, lineHeight: 12 },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginHorizontal: 20,
    marginTop: 20,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 12, height: 12, borderRadius: 4, borderWidth: 1 },
  legendAvailable: { backgroundColor: '#FFFFFF', borderColor: colors.line },
  legendSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  legendHeld: { backgroundColor: colors.softGold, borderColor: colors.status.gold.border },
  legendSold: { backgroundColor: colors.surfaceAlt, borderColor: colors.surfaceAlt },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  holdButton: { flex: 1, maxWidth: 220 },
  errorText: { marginBottom: 8 },
});
