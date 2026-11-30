import { Bell, CalendarDays, MapPin, Ticket as TicketIcon } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { clubGreeting } from '@kickoff/shared';
import {
  AppText,
  Card,
  EmptyState,
  LiveTag,
  PageScroll,
  Screen,
  SectionHeading,
  Skeleton,
} from '@/components/ui';
import { useTranslator } from '@/lib/i18n';
import { useProfile } from '@/lib/queries/profile';
import { useTenantDisplay } from '@/lib/display';
import { colors, radii, shadow } from '@/lib/theme';

/**
 * Home shell.
 *
 * Reboot state: fixture, news, seat and pass data came from query modules
 * deleted with the old schema — those sections return as the data layer is
 * rebuilt against `supabase/migrations/0001_init.sql`. The shell keeps the
 * layout, greeting and navigation so screens land back into it.
 */
export default function HomeScreen() {
  const t = useTranslator();
  const router = useRouter();
  const profileQuery = useProfile();
  const display = useTenantDisplay();

  const profile = profileQuery.data;
  const firstName = (profile?.fullName ?? 'there').split(' ')[0];
  const loading = profileQuery.isLoading;

  return (
    <Screen>
      <PageScroll bottom={118}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.logo}>
              <AppText variant="h3" color={colors.ink} style={styles.logoText}>
                X
              </AppText>
            </View>
            <View>
              <AppText variant="h3" style={styles.brand}>{t('KICKOFF')}</AppText>
              <AppText variant="caption" color={colors.muted} style={styles.brandSub}>{t('MEMBER APP')}</AppText>
            </View>
          </View>
          <View style={styles.headerRight}>
            <LiveTag />
            <Pressable style={styles.iconButton} onPress={() => router.push('/profile')}>
              <Bell size={18} color={colors.text} />
            </Pressable>
            <Pressable onPress={() => router.push('/profile')} style={styles.avatar}>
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
          <AppText variant="h2" style={styles.greetingTitle}>{t('Are you ready for match day?')}</AppText>
        </View>

        {loading ? (
          <View style={styles.heroWrap}>
            <Skeleton height={330} radius={22} />
          </View>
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
            value="—"
            label={t('Active passes')}
            icon={<TicketIcon size={15} color={colors.primary} />}
          />
          <Stat
            value="—"
            label={t('Home fixtures')}
            icon={<CalendarDays size={15} color={colors.primary} />}
          />
          <Stat
            value="—"
            label={t('Seats on sale')}
            icon={<MapPin size={15} color={colors.primary} />}
          />
        </View>

        <View style={styles.section}>
          <SectionHeading title={t('Upcoming fixtures')} />
          <Card style={styles.listCard}>
            <EmptyState title={t('No upcoming fixtures')} description={t('Check back soon for the next match.')} />
          </Card>
        </View>

        <View style={styles.section}>
          <SectionHeading title={t('Latest news')} />
          <Card style={styles.listCard}>
            <EmptyState title={t('No news yet')} description={t('Club updates will land here.')} />
          </Card>
        </View>

        <View style={styles.section}>
          <SectionHeading title={t('Recent results')} />
          <Card style={styles.listCard}>
            <EmptyState title={t('No results yet')} description={t('Completed matches will be listed here.')} />
          </Card>
        </View>

        <View style={styles.footerNote}>
          <AppText variant="caption" color={colors.muted} style={styles.footerText}>{t('KICKOFF · SECURE TICKETS, LIVE GATE VALIDATION')}</AppText>
        </View>
      </PageScroll>
    </Screen>
  );
}

function Stat({ value, label, icon }: { value: string; label: string; icon: React.ReactNode }) {
  return (
    <View style={styles.stat}>
      <View style={styles.statIcon}>{icon}</View>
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
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greeting: { paddingHorizontal: 20, marginTop: 22, gap: 3 },
  greetingTitle: { fontSize: 28 },
  heroWrap: { marginHorizontal: 20, marginTop: 16, borderRadius: radii.xl, ...shadow },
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
    paddingHorizontal: 10,
    paddingVertical: 11,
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
  statLabel: { fontSize: 7, letterSpacing: 0.5 },
  section: { marginTop: 28, paddingLeft: 20 },
  listCard: { marginRight: 20, paddingHorizontal: 14, paddingVertical: 14 },
  footerNote: { paddingHorizontal: 20, marginTop: 26 },
  footerText: { fontSize: 8, letterSpacing: 0.7, textAlign: 'center' },
});
