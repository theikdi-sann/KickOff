import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarDays, Clock, DoorOpen, Layers, MapPin } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import {
  formatFullDate,
  formatMatchTime,
  formatMoney,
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
import { useTenantDisplay } from '@/lib/display';
import { useTranslator } from '@/lib/i18n';
import { ticketGateLabel, useMyTicket } from '@/lib/queries/tickets';
import { colors, radii, shadow } from '@/lib/theme';

export default function TicketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const t = useTranslator();
  const display = useTenantDisplay();
  const ticket = useMyTicket(id);
  const { width } = useWindowDimensions();
  const qrSize = Math.min(Math.max(width - 140, 180), 240);

  const pass = ticket.data;

  return (
    <Screen>
      <ScreenHeader
        title={t('Your pass')}
        subtitle={pass?.orderNumber}
        onBack={() => router.back()}
        right={
          pass ? (
            <Pill
              label={pass.ticketStatus === 'CHECKED_IN' ? t('CHECKED IN') : t('VALID')}
              tone={pass.ticketStatus === 'CHECKED_IN' ? 'muted' : 'green'}
            />
          ) : undefined
        }
      />

      {ticket.isLoading ? (
        <View style={styles.loading}>
          <Skeleton height={420} radius={radii.xl} />
        </View>
      ) : ticket.isError ? (
        <View style={styles.loading}>
          <Card>
            <ErrorState
              title={t('This pass could not load')}
              description={ticket.error instanceof Error ? ticket.error.message : undefined}
              onRetry={() => void ticket.refetch()}
            />
          </Card>
        </View>
      ) : !pass ? (
        <View style={styles.loading}>
          <Card>
            <ErrorState
              title={t('Pass not found')}
              description={t('This pass may belong to another account or no longer be valid.')}
            />
            <PrimaryButton
              label={t('Back to fixtures')}
              onPress={() => router.replace('/')}
              style={styles.missingButton}
            />
          </Card>
        </View>
      ) : (
        <PageScroll bottom={40}>
          <View style={styles.passWrap}>
            <Card style={styles.passCard}>
              <View style={styles.passTop}>
                <Crest short={pass.opponentShort} size={46} />
                <View style={styles.passTitle}>
                  <AppText variant="caption" color={colors.muted}>
                    {pass.competition} · {pass.season}
                  </AppText>
                  <AppText variant="h2" numberOfLines={1}>
                    {pass.opponent}
                  </AppText>
                </View>
              </View>

              <View style={styles.metaList}>
                <MetaRow
                  icon={<CalendarDays size={15} color={colors.muted} />}
                  text={formatFullDate(pass.kickOffAt, display)}
                />
                <MetaRow
                  icon={<Clock size={15} color={colors.muted} />}
                  text={formatMatchTime(pass.kickOffAt, display)}
                />
                <MetaRow
                  icon={<MapPin size={15} color={colors.muted} />}
                  text={[pass.venueName, pass.venueCity].filter(Boolean).join(', ')}
                />
                <MetaRow
                  icon={<Layers size={15} color={colors.muted} />}
                  text={`${t('ZONE')}: ${pass.zoneName ?? '—'}`}
                />
                <MetaRow
                  icon={<DoorOpen size={15} color={colors.muted} />}
                  text={`${t('GATE')}: ${
                    pass.gates.length > 0 ? ticketGateLabel(pass.gates) : t('Not assigned')
                  }`}
                />
              </View>

              <Divider dashed />

              <View style={styles.seatBlock}>
                <AppText variant="caption" color={colors.muted} style={styles.seatEyebrow}>
                  {t('YOUR SEAT')}
                </AppText>
                <AppText variant="display" style={styles.seatLabel}>
                  {pass.seat.seatLabel ?? '—'}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {t('Row')} {pass.seat.rowLabel ?? '—'} · {t('Seat')} {pass.seat.seatNumber ?? '—'}
                </AppText>
              </View>

              <View style={styles.qrWrap}>
                {pass.qrToken ? (
                  <QRCode
                    value={pass.qrToken}
                    size={qrSize}
                    color={colors.ink}
                    backgroundColor="#FFFFFF"
                  />
                ) : (
                  <AppText variant="small" color={colors.muted}>
                    {t('This pass has no entry code.')}
                  </AppText>
                )}
              </View>

              <AppText variant="caption" color={colors.muted} style={styles.qrNote}>
                {t('Show this code at the gate. Each pass scans once.')}
              </AppText>

              <Divider dashed />

              <View style={styles.receiptRow}>
                <View>
                  <AppText variant="caption" color={colors.muted}>
                    {t('ORDER')}
                  </AppText>
                  <AppText variant="small">{pass.orderNumber}</AppText>
                </View>
                <View style={styles.receiptRight}>
                  <AppText variant="caption" color={colors.muted}>
                    {t('PRICE')}
                  </AppText>
                  <AppText variant="small">
                    {formatMoney(pass.price, pass.currency, display.locale)}
                  </AppText>
                </View>
              </View>
            </Card>
          </View>
        </PageScroll>
      )}
    </Screen>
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
  missingButton: { marginTop: 16 },
  passWrap: { paddingHorizontal: 20, paddingTop: 12 },
  passCard: { padding: 20, borderRadius: radii.xl, ...shadow },
  passTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  passTitle: { flex: 1, gap: 2 },
  metaList: { marginTop: 16, gap: 8 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  seatBlock: { alignItems: 'center', paddingVertical: 8 },
  seatEyebrow: { fontSize: 9, letterSpacing: 1.6 },
  seatLabel: { fontSize: 54, lineHeight: 58 },
  qrWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.lg,
    minHeight: 190,
  },
  qrNote: { textAlign: 'center', marginTop: 12 },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  receiptRight: { alignItems: 'flex-end' },
});
