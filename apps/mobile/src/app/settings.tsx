import { LogOut } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Card, PrimaryButton, Screen, ScreenHeader } from '@/components/ui';
import { useTranslator } from '@/lib/i18n';
import { errorMessage } from '@/lib/api';
import { signOut } from '@/lib/auth';
import { colors } from '@/lib/theme';

/**
 * Settings shell.
 *
 * Reboot state: the push-notification and account-deletion flows lived in
 * Edge Functions (`devices`, `delete-account`) that are gone with the old
 * schema — both return when their functions are rebuilt against
 * `supabase/migrations/0001_init.sql`.
 */
export default function SettingsScreen() {
  const t = useTranslator();
  const router = useRouter();

  const handleSignOut = () => {
    Alert.alert(
      t('Sign out?'),
      "You'll need to sign in again to access your passes.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: t('Sign out'),
          style: 'destructive',
          onPress: () => {
            void signOut()
              .then(() => router.replace('/(auth)/welcome'))
              .catch((error) => Alert.alert(t('Sign out failed'), errorMessage(error)));
          },
        },
      ],
    );
  };

  return (
    <Screen>
      <ScreenHeader title={t('Settings')} subtitle="Account" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <AppText variant="caption" color={colors.muted} style={styles.sectionLabel}>{t('PREFERENCES')}</AppText>
        <Card style={styles.card}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="label">{t('Language')}</AppText>
              <AppText variant="small" color={colors.muted} style={styles.rowDetail}>{t('More languages coming soon')}</AppText>
            </View>
            <AppText variant="label" color={colors.primary}>
              English
            </AppText>
          </View>
        </Card>

        <AppText variant="caption" color={colors.muted} style={styles.sectionLabel}>{t('LEGAL')}</AppText>
        <Card style={styles.card}>
          <LegalRow label={t('Terms of use')} onPress={() => router.push('/legal/terms')} />
          <LegalRow label={t('Privacy policy')} onPress={() => router.push('/legal/privacy')} />
          <LegalRow
            label={t('Refund policy')}
            onPress={() => router.push('/legal/refund')}
            last
          />
        </Card>

        <AppText variant="caption" color={colors.muted} style={styles.sectionLabel}>{t('ACCOUNT')}</AppText>
        <PrimaryButton
          label={t('Sign out')}
          tone="dark"
          icon={<LogOut size={16} color="#FFFFFF" />}
          onPress={handleSignOut}
          style={styles.action}
        />

        <AppText variant="caption" color={colors.muted} style={styles.version}>{t('KICKOFF MEMBER APP · v0.1.0')}</AppText>
      </ScrollView>
    </Screen>
  );
}

function LegalRow({
  label,
  onPress,
  last,
}: {
  label: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, last && { borderBottomWidth: 0 }, pressed && { opacity: 0.7 }]}>
      <AppText variant="label" style={styles.flex}>
        {label}
      </AppText>
      <AppText variant="label" color={colors.muted}>
        ›
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 48 },
  sectionLabel: { fontSize: 9, letterSpacing: 1, marginTop: 22, marginBottom: 9, marginLeft: 2 },
  card: { paddingHorizontal: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  flex: { flex: 1 },
  rowDetail: { fontSize: 11, marginTop: 2 },
  action: { marginTop: 2 },
  version: { textAlign: 'center', fontSize: 8, letterSpacing: 0.8, marginTop: 24 },
});
