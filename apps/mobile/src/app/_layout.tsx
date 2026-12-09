import { BarlowCondensed_600SemiBold, BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed';
import { Inter_400Regular, Inter_500Medium, Inter_700Bold } from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { StripeRoot } from '@/components/StripeRoot';
import { PushRegistrar } from '@/components/PushRegistrar';
import { ClubThemeProvider } from '@/lib/club-theme';
import { useClub } from '@/lib/display';
import { useTranslator } from '@/lib/i18n';
import { QueryProvider } from '@/lib/queries/query-provider';
import { AppProvider, useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

/** Branded boot screen shown while fonts load and the session hydrates. */
function BrandSplash() {
  const t = useTranslator();
  return (
    <View style={styles.splash}>
      <Image
        source={require('../../assets/images/brand-mark.png')}
        style={styles.mark}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
      <Text style={styles.wordmark}>{t('KICKOFF')}</Text>
      <Text style={styles.tagline}>{t('MATCHDAY, SIMPLIFIED')}</Text>
      <ActivityIndicator color={colors.accent} style={styles.spinner} />
    </View>
  );
}

function RootNavigator() {
  const { hydrated } = useApp();
  const club = useClub();
  if (!hydrated) return <BrandSplash />;

  const accent = club.data?.app_primary_color ?? club.data?.primary_color ?? undefined;

  return (
    <ClubThemeProvider primary={accent}>
      <PushRegistrar />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'slide_from_right',
        }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="match/[id]" />
        <Stack.Screen name="seats/[matchId]" />
        <Stack.Screen name="checkout" options={{ presentation: 'modal' }} />
        <Stack.Screen name="ticket/[id]" />
        <Stack.Screen name="news/[id]" />
        <Stack.Screen name="orders" />
      </Stack>
    </ClubThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_700Bold,
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => undefined);
  }, [fontsLoaded]);

  // The providers wrap the boot gate, not the other way round: the splash
  // renders before fonts load, and C10.2 made it read the club's locale through
  // React Query. An early `return <BrandSplash />` sits outside the provider
  // tree and throws "No QueryClient set" on every cold start.
  return (
    <StripeRoot>
      <QueryProvider>
        <AppProvider>
          <StatusBar style="dark" />
          {fontsLoaded ? <RootNavigator /> : <BrandSplash />}
        </AppProvider>
      </QueryProvider>
    </StripeRoot>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.night,
  },
  mark: {
    width: 132,
    height: 69,
  },
  wordmark: {
    marginTop: 18,
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 6,
  },
  tagline: {
    marginTop: 6,
    color: 'rgba(236, 253, 245, 0.45)',
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 2.5,
  },
  spinner: {
    marginTop: 26,
  },
});
