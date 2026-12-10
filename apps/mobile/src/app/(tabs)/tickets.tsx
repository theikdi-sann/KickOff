import { useRouter } from 'expo-router';
import { Gift, Ticket as TicketIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import {
  AppText,
  Card,
  EmptyState,
  ErrorState,
  PageScroll,
  PrimaryButton,
  Screen,
  Skeleton,
} from '@/components/ui';
import { MatchdayPassCard } from '@/components/MatchdayPassCard';
import { useClubTheme } from '@/lib/club-theme';
import { useTenantDisplay } from '@/lib/display';
import { useTranslator } from '@/lib/i18n';
import { useMyTickets } from '@/lib/queries/tickets';
import { colors, radii } from '@/lib/theme';

export default function TicketsScreen() {
  const t = useTranslator();
  const router = useRouter();
  const theme = useClubTheme();
  const display = useTenantDisplay();
  const tickets = useMyTickets();
  const passes = tickets.data ?? [];

  return (
    <Screen>
      <PageScroll bottom={118} contentStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <AppText variant="h2">{t('My tickets')}</AppText>
            <AppText variant="small" color={colors.muted}>
              {t('Slide a pass to reveal the gate QR')}
            </AppText>
          </View>
          <View style={[styles.countPill, { backgroundColor: theme.primarySoft }]}>
            <TicketIcon size={14} color={theme.primaryStrong} />
            <AppText variant="label" color={theme.primaryStrong}>
              {passes.length}
            </AppText>
          </View>
        </View>

        {tickets.isLoading ? (
          <View style={styles.list}>
            <Skeleton height={260} radius={radii.xl} />
            <Skeleton height={260} radius={radii.xl} />
          </View>
        ) : tickets.isError ? (
          <Card>
            <ErrorState
              title={t('Passes could not load')}
              description={tickets.error instanceof Error ? tickets.error.message : undefined}
              onRetry={() => void tickets.refetch()}
            />
          </Card>
        ) : passes.length === 0 ? (
          <Card>
            <EmptyState
              title={t('No tickets yet')}
              description={t('Book a seat and your matchday pass will appear here.')}
            />
            <PrimaryButton
              label={t('Browse fixtures')}
              onPress={() => router.push('/matches' as never)}
              color={theme.primary}
              textColor={theme.onPrimary}
              style={styles.emptyButton}
            />
          </Card>
        ) : (
          <View style={styles.list}>
            {passes.map((pass) => (
              <MatchdayPassCard
                key={pass.ticketId}
                pass={pass}
                accent={theme.primary}
                accentDeep={theme.primaryDeep}
                accentSoft={theme.primarySoft}
                accentText={theme.primaryStrong}
                locale={display.locale}
                timezone={display.timezone}
                onOpen={() =>
                  router.push({ pathname: '/ticket/[id]', params: { id: pass.ticketId } })
                }
                labels={{
                  reveal: t('Slide to reveal QR'),
                  hide: t('Hide QR'),
                  transfer: t('Transfer'),
                  open: t('Open full pass'),
                  checkedIn: t('CHECKED IN'),
                  valid: t('VALID'),
                  seat: t('Seat'),
                  row: t('Row'),
                  zone: t('ZONE'),
                  gate: t('GATE'),
                  gateUnassigned: t('Not assigned'),
                }}
              />
            ))}
          </View>
        )}

        <View style={[styles.previewCard, { borderColor: theme.primarySoft }]}>
          <View style={[styles.previewIcon, { backgroundColor: theme.primarySoft }]}>
            <Gift size={16} color={theme.primaryStrong} />
          </View>
          <View style={styles.previewText}>
            <AppText variant="body">{t('Fan rewards & points')}</AppText>
            <AppText variant="caption" color={colors.muted}>
              {t('Earn points, unlock perks and transfer passes.')}
            </AppText>
          </View>
          <AppText variant="caption" color={colors.muted}>
            {t('Coming soon')}
          </AppText>
        </View>
      </PageScroll>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 12 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  list: { gap: 14 },
  emptyButton: { marginTop: 16 },
  previewCard: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radii.lg,
    padding: 12,
    opacity: 0.65,
  },
  previewIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewText: { flex: 1, gap: 2 },
});
