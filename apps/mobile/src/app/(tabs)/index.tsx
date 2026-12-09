import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { CalendarDays, ChevronRight, MapPin, Ticket as TicketIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  clubGreeting,
  formatMatchDate,
  formatMatchTime,
  formatMoney,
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
  SectionHeading,
  Skeleton,
} from '@/components/ui';
import { useClub, useTenantDisplay } from '@/lib/display';
import { useClubTheme } from '@/lib/club-theme';
import { useTranslator } from '@/lib/i18n';
import { useProfile } from '@/lib/queries/profile';
import { useMatchCatalog, type MatchCatalogRow } from '@/lib/queries/sales';
import { useMyTickets } from '@/lib/queries/tickets';
import { colors, radii, shadow } from '@/lib/theme';

export default function HomeScreen() {
  const t = useTranslator();
  const router = useRouter();
  const theme = useClubTheme();
  const profileQuery = useProfile();
  const display = useTenantDisplay();
  const club = useClub();
  const tenantId = club.data?.id;
  const catalog = useMatchCatalog(tenantId);
  const tickets = useMyTickets();

  const profile = profileQuery.data;
  const firstName = (profile?.fullName ?? 'there').split(' ')[0];
  const matches = catalog.data ?? [];
  const next = matches.find((match) => match.is_on_sale) ?? matches[0];
  const seatsOnSale = matches.reduce((sum, match) => sum + match.seats_available, 0);

  return (
    <Screen>
      <PageScroll bottom={118}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={[styles.logo, { backgroundColor: theme.primarySoft }]}>
              <AppText variant="h3" color={theme.primaryStrong} style={styles.logoText}>
                X
              </AppText>
            </View>
            <View>
              <AppText variant="h3" style={styles.brand}>{t('KICKOFF')}</AppText>
              <AppText variant="caption" color={colors.muted} style={styles.brandSub}>
                {club.data?.name?.toUpperCase() ?? t('MEMBER APP')}
              </AppText>
            </View>
          </View>
          <View style={styles.headerRight}>
            <Pressable
              style={[styles.passPill, { backgroundColor: theme.primarySoft }]}
              onPress={() => router.push('/tickets' as never)}>
              <TicketIcon size={14} color={theme.primaryStrong} />
              <AppText variant="label" color={theme.primaryStrong}>
                {tickets.data?.length ?? 0}
              </AppText>
            </Pressable>
            <Pressable
              onPress={() => router.push('/profile')}
              style={[styles.avatar, { backgroundColor: theme.primary }]}>
              <AppText variant="label" color="#FFFFFF">
                {profile?.initials ?? 'KO'}
              </AppText>
            </Pressable>
          </View>
        </View>

        <View style={styles.greeting}>
          <AppText variant="body" color={colors.muted}>
            {clubGreeting(new Date(), display.timezone, display.locale)}, {firstName}.
          </AppText>
          <AppText variant="h2" style={styles.greetingTitle}>
            {t('Are you ready for match day?')}
          </AppText>
        </View>

        {catalog.isLoading ? (
          <View style={styles.heroWrap}>
            <Skeleton height={300} radius={radii.xl} />
          </View>
        ) : catalog.isError ? (
          <Card style={styles.heroWrap}>
            <ErrorState
              title={t('Fixtures could not load')}
              description={catalog.error instanceof Error ? catalog.error.message : undefined}
              onRetry={() => void catalog.refetch()}
            />
          </Card>
        ) : next ? (
          <NextMatchCard
            match={next}
            locale={display.locale}
            timezone={display.timezone}
            accent={theme.primary}
            accentDeep={theme.primaryDeep}
            accentText={theme.onPrimary}
            onPress={() => router.push({ pathname: '/match/[id]', params: { id: next.match_id } })}
          />
        ) : (
          <Card style={styles.heroWrap}>
            <EmptyState
              title={t('No fixtures on sale')}
              description={t('The next home fixture will appear here as soon as the club publishes it.')}
            />
          </Card>
        )}

        <View style={styles.statsRow}>
          <Stat
            value={tickets.isLoading ? '—' : String(tickets.data?.length ?? 0)}
            label={t('Active passes')}
            icon={<TicketIcon size={15} color={theme.primary} />}
            soft={theme.primarySoft}
          />
          <Stat
            value={String(matches.length)}
            label={t('Home fixtures')}
            icon={<CalendarDays size={15} color={theme.primary} />}
            soft={theme.primarySoft}
          />
          <Stat
            value={String(seatsOnSale)}
            label={t('Seats on sale')}
            icon={<MapPin size={15} color={theme.primary} />}
            soft={theme.primarySoft}
          />
        </View>

        <View style={styles.section}>
          <SectionHeading title={t('Upcoming fixtures')} />
          {catalog.isLoading ? (
            <Card style={styles.listCard}>
              <Skeleton height={64} />
              <Skeleton height={64} style={{ marginTop: 10 }} />
            </Card>
          ) : matches.length === 0 ? (
            <Card style={styles.listCard}>
              <EmptyState
                title={t('No upcoming fixtures')}
                description={t('Check back soon for the next match.')}
              />
            </Card>
          ) : (
            <Card style={styles.listCard}>
              {matches.map((match, index) => (
                <FixtureRow
                  key={match.match_id}
                  match={match}
                  locale={display.locale}
                  timezone={display.timezone}
                  last={index === matches.length - 1}
                  onPress={() =>
                    router.push({ pathname: '/match/[id]', params: { id: match.match_id } })
                  }
                />
              ))}
            </Card>
          )}
        </View>

        <View style={styles.footerNote}>
          <AppText variant="caption" color={colors.muted} style={styles.footerText}>
            {t('KICKOFF · SECURE TICKETS, LIVE GATE VALIDATION')}
          </AppText>
        </View>
      </PageScroll>
    </Screen>
  );
}

function NextMatchCard({
  match,
  locale,
  timezone,
  accent,
  accentDeep,
  accentText,
  onPress,
}: {
  match: MatchCatalogRow;
  locale: string;
  timezone: string;
  accent: string;
  accentDeep: string;
  accentText: string;
  onPress: () => void;
}) {
  const t = useTranslator();
  const price = formatMoney(match.min_price, match.currency, locale);

  return (
    <LinearGradient
      colors={[accent, accentDeep]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.heroWrap, styles.hero]}>
      <View style={styles.heroTop}>
        <Pill
          label={match.is_on_sale ? t('ON SALE') : t('COMING SOON')}
          tone={match.is_on_sale ? 'green' : 'muted'}
        />
        <AppText variant="caption" color={colors.nightMuted}>
          {match.competition} · {match.season}
        </AppText>
      </View>

      <View style={styles.heroMatchRow}>
        <Crest short={match.opponent_short} size={58} />
        <View style={styles.heroOpponent}>
          <AppText variant="caption" color={colors.nightMuted}>
            {t('NEXT HOME FIXTURE')}
          </AppText>
          <AppText variant="h2" color="#FFFFFF" numberOfLines={1}>
            {match.opponent}
          </AppText>
          <AppText variant="small" color={colors.nightMuted}>
            {formatMatchDate(match.kick_off_at, { locale, timezone })} ·{' '}
            {formatMatchTime(match.kick_off_at, { locale, timezone })}
          </AppText>
        </View>
      </View>

      <View style={styles.heroMetaRow}>
        <View style={styles.heroMeta}>
          <MapPin size={14} color={colors.nightMuted} />
          <AppText variant="small" color={colors.nightMuted} numberOfLines={1}>
            {match.venue_name}
          </AppText>
        </View>
        <AppText variant="small" color="#FFFFFF">
          {t('From')} {price}
        </AppText>
      </View>

      <PrimaryButton
        label={
          match.is_on_sale
            ? `${t('Get tickets')} · ${match.seats_available} ${t('left')}`
            : t('View fixture')
        }
        color={accentText}
        textColor={accent}
        onPress={onPress}
        style={styles.heroButton}
      />
    </LinearGradient>
  );
}

function FixtureRow({
  match,
  locale,
  timezone,
  last,
  onPress,
}: {
  match: MatchCatalogRow;
  locale: string;
  timezone: string;
  last: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.fixtureRow,
        !last && styles.fixtureDivider,
        pressed && { opacity: 0.7 },
      ]}>
      <Crest short={match.opponent_short} size={38} />
      <View style={styles.fixtureInfo}>
        <AppText variant="body" numberOfLines={1}>
          {match.opponent}
        </AppText>
        <AppText variant="caption" color={colors.muted}>
          {formatMatchDate(match.kick_off_at, { locale, timezone })} ·{' '}
          {formatMatchTime(match.kick_off_at, { locale, timezone })}
        </AppText>
      </View>
      <View style={styles.fixtureRight}>
        <AppText variant="small">
          {formatMoney(match.min_price, match.currency, locale)}
        </AppText>
        <AppText variant="caption" color={colors.muted}>
          {match.seats_available} {match.is_on_sale ? 'left' : 'seats'}
        </AppText>
      </View>
      <ChevronRight size={18} color={colors.muted} />
    </Pressable>
  );
}

function Stat({
  value,
  label,
  icon,
  soft,
}: {
  value: string;
  label: string;
  icon: React.ReactNode;
  soft?: string;
}) {
  return (
    <View style={styles.stat}>
      <View style={[styles.statIcon, soft ? { backgroundColor: soft } : null]}>{icon}</View>
      <View>
        <AppText variant="h3" style={styles.statValue}>
          {value}
        </AppText>
        <AppText variant="caption" color={colors.muted} style={styles.statLabel}>
          {label.toUpperCase()}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { fontSize: 23, lineHeight: 25 },
  brand: { letterSpacing: 1.4, lineHeight: 25 },
  brandSub: { fontSize: 8, letterSpacing: 1.2 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  greeting: { paddingHorizontal: 20, marginTop: 22, gap: 3 },
  greetingTitle: { fontSize: 28 },
  heroWrap: { marginHorizontal: 20, marginTop: 16, borderRadius: radii.xl, ...shadow },
  hero: { padding: 20 },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  heroMatchRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroOpponent: { flex: 1, gap: 2 },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    gap: 12,
  },
  heroMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  heroButton: { marginTop: 18 },
  statsRow: { flexDirection: 'row', gap: 8, marginHorizontal: 20, marginTop: 14 },
  stat: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  statIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: colors.softGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: { fontSize: 18, lineHeight: 20 },
  statLabel: { fontSize: 8, letterSpacing: 0.5 },
  section: { marginHorizontal: 20, marginTop: 26 },
  listCard: { marginTop: 12, paddingVertical: 4, paddingHorizontal: 0 },
  fixtureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  fixtureDivider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  fixtureInfo: { flex: 1, gap: 2 },
  fixtureRight: { alignItems: 'flex-end', gap: 2 },
  footerNote: { marginTop: 28, paddingHorizontal: 20 },
  footerText: { fontSize: 9, letterSpacing: 1.2, textAlign: 'center' },
});
