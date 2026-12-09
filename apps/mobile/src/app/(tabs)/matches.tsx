import { useRouter } from 'expo-router';
import { CalendarDays, ChevronRight, MapPin } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatMatchDate, formatMatchTime, formatMoney } from '@kickoff/shared';
import {
  AppText,
  Card,
  EmptyState,
  ErrorState,
  PageScroll,
  Pill,
  Screen,
  Skeleton,
} from '@/components/ui';
import { useClubTheme } from '@/lib/club-theme';
import { useClub, useTenantDisplay } from '@/lib/display';
import { useTranslator } from '@/lib/i18n';
import { useMatchCatalog, type MatchCatalogRow } from '@/lib/queries/sales';
import { colors, radii } from '@/lib/theme';

export default function MatchesScreen() {
  const t = useTranslator();
  const router = useRouter();
  const theme = useClubTheme();
  const club = useClub();
  const display = useTenantDisplay();
  const catalog = useMatchCatalog(club.data?.id);
  const matches = catalog.data ?? [];

  return (
    <Screen>
      <PageScroll bottom={118} contentStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <AppText variant="h2">{t('Home fixtures')}</AppText>
            <AppText variant="small" color={colors.muted}>
              {club.data?.name ?? t('Your club')} · {matches.length} {t('open')}
            </AppText>
          </View>
          <View style={[styles.countPill, { backgroundColor: theme.primarySoft }]}>
            <CalendarDays size={14} color={theme.primaryStrong} />
            <AppText variant="label" color={theme.primaryStrong}>
              {matches.length}
            </AppText>
          </View>
        </View>

        {catalog.isLoading ? (
          <View style={styles.list}>
            <Skeleton height={150} radius={radii.lg} />
            <Skeleton height={150} radius={radii.lg} />
          </View>
        ) : catalog.isError ? (
          <Card>
            <ErrorState
              title={t('Fixtures could not load')}
              description={catalog.error instanceof Error ? catalog.error.message : undefined}
              onRetry={() => void catalog.refetch()}
            />
          </Card>
        ) : matches.length === 0 ? (
          <Card>
            <EmptyState
              title={t('No upcoming fixtures')}
              description={t('Check back soon for the next home match.')}
            />
          </Card>
        ) : (
          <View style={styles.list}>
            {matches.map((match) => (
              <FixtureCard
                key={match.match_id}
                match={match}
                locale={display.locale}
                timezone={display.timezone}
                accent={theme.primary}
                accentSoft={theme.primarySoft}
                accentText={theme.primaryStrong}
                onPress={() =>
                  router.push({ pathname: '/match/[id]', params: { id: match.match_id } })
                }
              />
            ))}
          </View>
        )}
      </PageScroll>
    </Screen>
  );
}

function FixtureCard({
  match,
  locale,
  timezone,
  accent,
  accentSoft,
  accentText,
  onPress,
}: {
  match: MatchCatalogRow;
  locale: string;
  timezone: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  onPress: () => void;
}) {
  const t = useTranslator();
  const date = new Date(match.kick_off_at);

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [pressed && { opacity: 0.85 }]}>
      <Card style={styles.card}>
        <View style={styles.cardTop}>
          <View style={[styles.dateBox, { backgroundColor: accentSoft }]}>
            <AppText variant="h3" color={accentText}>
              {date.getDate()}
            </AppText>
            <AppText variant="caption" color={accentText}>
              {date.toLocaleString(locale, { month: 'short' }).toUpperCase()}
            </AppText>
          </View>
          <View style={styles.matchInfo}>
            <View style={styles.eyebrowRow}>
              <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                {match.competition}
              </AppText>
              <Pill
                label={match.is_on_sale ? t('ON SALE') : t('COMING SOON')}
                tone={match.is_on_sale ? 'green' : 'muted'}
              />
            </View>
            <AppText variant="h3" numberOfLines={1}>
              vs {match.opponent}
            </AppText>
            <View style={styles.metaRow}>
              <MapPin size={12} color={colors.muted} />
              <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                {match.venue_name} · {formatMatchDate(match.kick_off_at, { locale, timezone })} ·{' '}
                {formatMatchTime(match.kick_off_at, { locale, timezone })}
              </AppText>
            </View>
          </View>
        </View>

        <View style={styles.cardBottom}>
          <View>
            <AppText variant="caption" color={colors.muted}>
              {t('From')}
            </AppText>
            <AppText variant="h3">{formatMoney(match.min_price, match.currency, locale)}</AppText>
            <AppText variant="caption" color={accentText}>
              {match.seats_available} {t('seats left')}
            </AppText>
          </View>
          <View style={[styles.cta, { backgroundColor: accent }]}>
            <AppText variant="label" color="#FFFFFF">
              {t('Select seats')}
            </AppText>
            <ChevronRight size={15} color="#FFFFFF" />
          </View>
        </View>
      </Card>
    </Pressable>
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
  list: { gap: 12 },
  card: { padding: 16, gap: 14 },
  cardTop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  dateBox: {
    width: 52,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchInfo: { flex: 1, gap: 3 },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 12,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
});
