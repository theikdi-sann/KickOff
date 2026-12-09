import type { ConfigContext, ExpoConfig } from 'expo/config';
import { brand } from '@kickoff/shared/theme';

/**
 * Dynamic, per-club Expo config.
 *
 * One codebase produces one app per club. Build-time values come from the
 * club's EAS environment (see `eas.json`); runtime branding (colours, logo,
 * display name inside the app) still comes from `public_tenants`.
 *
 * Every value has a safe fallback so `expo start` keeps working without a
 * white-label environment.
 */
const appName = process.env.APP_NAME ?? 'KickOff';
const projectSlug = process.env.EAS_PROJECT_SLUG ?? 'kickoff';
const appScheme = process.env.APP_SCHEME ?? 'kickoff';
const androidPackage = process.env.ANDROID_PACKAGE ?? 'app.kickoff.fan';
const appIcon = process.env.APP_ICON ?? './assets/images/icon.png';
const appSplash = process.env.APP_SPLASH ?? './assets/images/splash-icon.png';
const splashBackground = process.env.APP_SPLASH_BACKGROUND ?? brand.night;
const adaptiveBackground = process.env.APP_ADAPTIVE_BACKGROUND ?? brand.night;
// When a club only supplies a background colour, leave the image unset so the
// colour is used. A per-club image can still override it.
const adaptiveBackgroundImage = process.env.APP_ADAPTIVE_BACKGROUND_IMAGE;
const adaptiveForeground =
  process.env.APP_ADAPTIVE_FOREGROUND ?? './assets/images/android-icon-foreground.png';
const adaptiveMonochrome =
  process.env.APP_ADAPTIVE_MONOCHROME ?? './assets/images/android-icon-monochrome.png';
const primaryColor = process.env.APP_PRIMARY_COLOR ?? brand.primary;
const googleServicesFile = process.env.GOOGLE_SERVICES_FILE || './google-services.json';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: appName,
  slug: projectSlug,
  version: '0.1.0',
  orientation: 'portrait',
  icon: appIcon,
  scheme: appScheme,
  userInterfaceStyle: 'light',
  android: {
    package: androidPackage,
    // Firebase Cloud Messaging. Each club's build gets its own
    // `google-services.json` (same Firebase project, different Android app).
    googleServicesFile,
    adaptiveIcon: {
      backgroundColor: adaptiveBackground,
      foregroundImage: adaptiveForeground,
      backgroundImage: adaptiveBackgroundImage,
      monochromeImage: adaptiveMonochrome,
    },
    predictiveBackGestureEnabled: false,
  },
  ios: {
    bundleIdentifier: process.env.IOS_BUNDLE_ID ?? 'app.kickoff.fan',
    supportsTablet: false,
  },
  web: {
    output: 'server',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: splashBackground,
        image: appSplash,
        imageWidth: 200,
      },
    ],
    'expo-sharing',
    'expo-secure-store',
    [
      'expo-notifications',
      {
        color: primaryColor,
        defaultChannel: 'default',
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    ...config.extra,
    clubSlug: process.env.EXPO_PUBLIC_CLUB_SLUG,
    functionsUrl:
      process.env.EXPO_PUBLIC_FUNCTIONS_URL ??
      (process.env.EXPO_PUBLIC_SUPABASE_URL
        ? `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1`
        : undefined),
    eas: {
      projectId: process.env.EAS_PROJECT_ID ?? '6f1ad5f2-435e-4d40-ae54-50772a22bdcb',
    },
  },
});
