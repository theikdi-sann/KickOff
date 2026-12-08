import { LinearGradient } from 'expo-linear-gradient';
import {
  Bell,
  ChevronRight,
  CreditCard,
  HelpCircle,
  LogOut,
  ReceiptText,
  ShieldCheck,
  Ticket as TicketIcon,
  UserRound,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { formatMoney, formatShortDate } from '@kickoff/shared';
import { AppText, Card, LiveTag, PageScroll, Pill, Screen } from '@/components/ui';
import { useTranslator } from '@/lib/i18n';
import { signOut } from '@/lib/auth';
import { useProfile } from '@/lib/queries/profile';
import { useMyOrders, useMyTickets } from '@/lib/queries/tickets';
import { useTenantDisplay } from '@/lib/display';
import { colors, radii } from '@/lib/theme';

/**
 * Profile shell.
 *
 * Reboot state: pass counts and spend totals came from the deleted
 * `tickets`/`orders` queries — those stats return when the data layer is
 * rebuilt against `supabase/migrations/0001_init.sql`.
 */
export default function ProfileScreen() {
  const t = useTranslator();
  const router = useRouter();
  const profileQuery = useProfile();
  const display = useTenantDisplay();
  const profile = profileQuery.data;
  const ticketsQuery = useMyTickets();
  const ordersQuery = useMyOrders();

  const passes = ticketsQuery.data?.length ?? 0;
  const orders = ordersQuery.data?.length ?? 0;
  const paidOrders = (ordersQuery.data ?? []).filter((order) => order.status === 'PAID');
  const spent = paidOrders.reduce((sum, order) => sum + order.total, 0);
  const spentCurrency = paidOrders[0]?.currency ?? display.currency;

  const confirmSignOut = () => {
    Alert.alert(t('Sign out?'), "You'll need to sign in again to access your passes.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: t('Sign out'),
        style: 'destructive',
        onPress: () => {
          // A failed sign-out must be reported: the supporter would otherwise
          // stay signed in and believe the session ended.
          void signOut().catch((error: unknown) => {
            Alert.alert(
              t('Sign out failed'),
              error instanceof Error ? error.message : 'Please try again in a moment.',
            );
          });
        },
      },
    ]);
  };

  return (
    <Screen>
      <PageScroll bottom={118}>
        <LinearGradient colors={[colors.primary, colors.primaryDark, colors.night]} style={styles.hero}>
          <View style={styles.heroTop}>
            <AppText variant="caption" color="rgba(255,255,255,0.6)" style={styles.heroEyebrow}>{t('SUPPORTER ACCOUNT')}</AppText>
            <LiveTag dark />
          </View>
          <View style={styles.identity}>
            <View style={styles.avatar}>
              <AppText variant="display" color="#FFFFFF" style={styles.initials}>
                {profile?.initials ?? 'KO'}
              </AppText>
            </View>
            <View style={styles.flex}>
              <AppText variant="h2" color="#FFFFFF">
                {profile?.fullName ?? 'KickOff supporter'}
              </AppText>
              <AppText variant="small" color={colors.nightMuted}>
                {profile?.email ?? t('Signed in')}
              </AppText>
              <View style={styles.verified}>
                <ShieldCheck size={12} color={colors.accent} />
                <AppText variant="caption" color={colors.accent} style={styles.verifiedText}>{t('VERIFIED MEMBER')}</AppText>
              </View>
            </View>
          </View>
          <View style={styles.heroStats}>
            <HeroStat
              value={ticketsQuery.isLoading ? '—' : String(passes)}
              label={t('ACTIVE PASSES')}
            />
            <View style={styles.heroDivider} />
            <HeroStat
              value={ordersQuery.isLoading ? '—' : String(orders)}
              label={t('ORDERS')}
            />
            <View style={styles.heroDivider} />
            <HeroStat
              value={
                ordersQuery.isLoading
                  ? '—'
                  : formatMoney(spent, spentCurrency, display.locale)
              }
              label={t('SPENT')}
            />
          </View>
        </LinearGradient>

        <View style={styles.body}>
          <Card style={styles.memberCard}>
            <View style={styles.memberRow}>
              <View style={styles.memberIcon}>
                <TicketIcon size={18} color={colors.primary} />
              </View>
              <View style={styles.flex}>
                <AppText variant="label">{t('Supporter since')}</AppText>
                <AppText variant="small" color={colors.muted}>
                  {profile?.joinedAt
                    ? formatShortDate(profile.joinedAt, { timezone: display.timezone, locale: display.locale })
                    : '—'}
                </AppText>
              </View>
              <Pill label="2026/27" tone="gold" />
            </View>
          </Card>

          <AppText variant="caption" color={colors.muted} style={styles.sectionLabel}>{t('ACCOUNT')}</AppText>
          <Card style={styles.menu}>
            <MenuItem
              icon={<UserRound size={18} color={colors.primary} />}
              label={t('Personal details')}
              detail={profile?.phone ?? 'Name, phone & password'}
              onPress={() => router.push('/profile/edit')}
            />
            <MenuItem
              icon={<ReceiptText size={18} color={colors.primary} />}
              label={t('Orders & receipts')}
              detail="Passes, receipts & history"
              onPress={() => router.push('/orders')}
            />
            <MenuItem
              icon={<CreditCard size={18} color={colors.primary} />}
              label={t('Payment methods')}
              detail="Cards are entered at checkout"
              onPress={() =>
                Alert.alert(
                  t('Payment methods'),
                  'Card details are collected securely by Stripe each time you check out. KickOff never stores your card number.',
                )
              }
            />
            <MenuItem
              icon={<Bell size={18} color={colors.primary} />}
              label={t('Settings & notifications')}
              detail="Reminders, language, account"
              onPress={() => router.push('/settings')}
              last
            />
          </Card>

          <AppText variant="caption" color={colors.muted} style={styles.sectionLabel}>{t('SUPPORT')}</AppText>
          <Card style={styles.menu}>
            <MenuItem
              icon={<HelpCircle size={18} color={colors.primary} />}
              label={t('Help & stadium info')}
              detail="Gates, travel, rules"
              onPress={() =>
                Alert.alert(
                  t('KickOff Arena'),
                  'Gates open 2 hours before kick-off and close 2 hours after. Scan your pass at any gate assigned to this fixture.',
                )
              }
            />
            <MenuItem
              icon={<ShieldCheck size={18} color={colors.primary} />}
              label={t('Ticket terms')}
              detail="Single-match passes"
              onPress={() => router.push('/legal/terms')}
              last
            />
          </Card>

          <Pressable onPress={confirmSignOut} style={styles.signOut}>
            <LogOut size={16} color={colors.danger} />
            <AppText variant="label" color={colors.danger}>{t('Sign out')}</AppText>
          </Pressable>

          <AppText variant="caption" color={colors.muted} style={styles.version}>{t('KICKOFF MEMBER APP · v0.1.0')}</AppText>
        </View>
      </PageScroll>
    </Screen>
  );
}

function HeroStat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.heroStat}>
      <AppText variant="h3" color="#FFFFFF" style={styles.heroStatValue}>
        {value}
      </AppText>
      <AppText variant="caption" color="rgba(255,255,255,0.5)" style={styles.heroStatLabel}>
        {label}
      </AppText>
    </View>
  );
}

function MenuItem({
  icon,
  label,
  detail,
  onPress,
  last,
}: {
  icon: React.ReactNode;
  label: string;
  detail: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.menuItem, last && { borderBottomWidth: 0 }, pressed && { opacity: 0.65 }]}>
      <View style={styles.menuIcon}>{icon}</View>
      <View style={styles.flex}>
        <AppText variant="label">{label}</AppText>
        <AppText variant="small" color={colors.muted} style={styles.menuDetail}>
          {detail}
        </AppText>
      </View>
      <ChevronRight size={17} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 26,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroEyebrow: { fontSize: 9, letterSpacing: 1.1 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 15, marginTop: 24 },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { fontSize: 34, lineHeight: 38 },
  flex: { flex: 1 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 7 },
  verifiedText: { fontSize: 8, letterSpacing: 0.8 },
  heroStats: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radii.md,
    paddingVertical: 12,
    marginTop: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  heroStat: { flex: 1, alignItems: 'center' },
  heroStatValue: { fontSize: 20, lineHeight: 23 },
  heroStatLabel: { fontSize: 7, letterSpacing: 0.7, marginTop: 2 },
  heroDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.14)' },
  body: { paddingHorizontal: 20, paddingTop: 18 },
  memberCard: { padding: 14 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  memberIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: colors.softGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: { fontSize: 9, letterSpacing: 1, marginTop: 24, marginBottom: 9, marginLeft: 2 },
  menu: { paddingHorizontal: 14 },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.softGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuDetail: { fontSize: 11, marginTop: 1 },
  signOut: {
    marginTop: 24,
    minHeight: 50,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.status.red.border,
    backgroundColor: colors.status.red.bg,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  version: { textAlign: 'center', fontSize: 8, letterSpacing: 0.8, marginTop: 18 },
});
