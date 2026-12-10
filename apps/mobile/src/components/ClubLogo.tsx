import { useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui';
import { useClubTheme } from '@/lib/club-theme';
import { clubInitials, clubLogoUrl, useClub } from '@/lib/display';
import { fonts } from '@/lib/theme';

/**
 * The active club's crest.
 *
 * Branding comes from `public_tenants` (app icon, falling back to the logo).
 * When neither exists — or the remote image fails to load — a club-coloured
 * tile with the club's initials keeps the header intact rather than leaving a
 * hole. Every screen that shows the club uses this one component so the three
 * surfaces cannot drift.
 */
export function ClubLogo({
  size = 36,
  radius,
  style,
}: {
  size?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const club = useClub();
  const theme = useClubTheme();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = clubLogoUrl(club.data);

  const dimensions = {
    width: size,
    height: size,
    borderRadius: radius ?? Math.round(size / 3),
  } as const;

  if (url && failedUrl !== url) {
    return (
      <Image
        source={{ uri: url }}
        onError={() => setFailedUrl(url)}
        style={[styles.image, dimensions]}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
    );
  }

  return (
    <View style={[styles.fallback, dimensions, { backgroundColor: theme.primary }, style]}>
      <AppText
        color={theme.onPrimary}
        style={[styles.initials, { fontSize: size * 0.38, lineHeight: size * 0.46 }]}>
        {clubInitials(club.data)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  image: { backgroundColor: 'rgba(255,255,255,0.12)' },
  fallback: { alignItems: 'center', justifyContent: 'center' },
  initials: { fontFamily: fonts.display, letterSpacing: 0.5 },
});
