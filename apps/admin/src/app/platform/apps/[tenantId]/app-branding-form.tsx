'use client';

import { useMemo, useState } from 'react';
import type { Database } from '@kickoff/shared';
import { createClient } from '@/lib/supabase/client';

export interface TenantAppRecord {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  appName: string | null;
  packageName: string | null;
  scheme: string | null;
  version: string | null;
  primaryColor: string | null;
  splashBackground: string | null;
  adaptiveBackground: string | null;
  iconUrl: string | null;
  splashUrl: string | null;
  adaptiveIconUrl: string | null;
  firebaseConfigUrl: string | null;
  easProfile: string | null;
  isEnabled: boolean;
}

type TenantAppInsert = Database['public']['Tables']['tenant_apps']['Insert'];

const DEFAULT_COLOR = '#0B6B3A';

function suggestPackage(slug: string) {
  return `app.kickoff.${slug.replace(/[^a-z0-9]/g, '')}`;
}

function suggestScheme(slug: string) {
  return slug.replace(/[^a-z0-9]/g, '');
}

export function AppBrandingForm({ initial }: { initial: TenantAppRecord }) {
  const [appName, setAppName] = useState(initial.appName ?? initial.tenantName);
  const [packageName, setPackageName] = useState(
    initial.packageName ?? suggestPackage(initial.tenantSlug),
  );
  const [scheme, setScheme] = useState(initial.scheme ?? suggestScheme(initial.tenantSlug));
  const [version, setVersion] = useState(initial.version ?? '0.1.0');
  const [primaryColor, setPrimaryColor] = useState(initial.primaryColor ?? DEFAULT_COLOR);
  const [splashBackground, setSplashBackground] = useState(
    initial.splashBackground ?? DEFAULT_COLOR,
  );
  const [adaptiveBackground, setAdaptiveBackground] = useState(
    initial.adaptiveBackground ?? DEFAULT_COLOR,
  );
  const [easProfile, setEasProfile] = useState(
    initial.easProfile ?? `club-${initial.tenantSlug}`,
  );
  const [isEnabled, setIsEnabled] = useState(initial.isEnabled);

  const [iconUrl, setIconUrl] = useState(initial.iconUrl);
  const [splashUrl, setSplashUrl] = useState(initial.splashUrl);
  const [adaptiveIconUrl, setAdaptiveIconUrl] = useState(initial.adaptiveIconUrl);
  const [firebaseConfigUrl, setFirebaseConfigUrl] = useState(initial.firebaseConfigUrl);

  const [iconFile, setIconFile] = useState<File | null>(null);
  const [splashFile, setSplashFile] = useState<File | null>(null);
  const [adaptiveFile, setAdaptiveFile] = useState<File | null>(null);
  const [firebaseFile, setFirebaseFile] = useState<File | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const canSubmit = useMemo(
    () =>
      appName.trim().length > 0 &&
      /^app\.kickoff\.[a-z0-9]+$/.test(packageName) &&
      /^[a-z][a-z0-9]*$/.test(scheme) &&
      /^#[0-9A-Fa-f]{6}$/.test(primaryColor) &&
      /^#[0-9A-Fa-f]{6}$/.test(splashBackground) &&
      /^#[0-9A-Fa-f]{6}$/.test(adaptiveBackground) &&
      easProfile.trim().length > 0,
    [
      appName,
      packageName,
      scheme,
      primaryColor,
      splashBackground,
      adaptiveBackground,
      easProfile,
    ],
  );

  async function upload(
    file: File | null,
    fileName: string,
    fallback: string | null,
  ): Promise<string | null> {
    if (!file) return fallback;

    const supabase = createClient();
    const path = `${initial.tenantId}/${fileName}`;
    const { error: uploadError } = await supabase.storage
      .from('branding')
      .upload(path, file, { upsert: true, contentType: file.type || undefined });

    if (uploadError) {
      throw new Error(`Upload failed for ${fileName}: ${uploadError.message}`);
    }

    return supabase.storage.from('branding').getPublicUrl(path).data.publicUrl;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    if (!canSubmit) {
      setError('Check the package, scheme and colour formats.');
      return;
    }

    setLoading(true);
    try {
      const [nextIcon, nextSplash, nextAdaptive, nextFirebase] = await Promise.all([
        upload(iconFile, 'icon.png', iconUrl),
        upload(splashFile, 'splash-icon.png', splashUrl),
        upload(adaptiveFile, 'adaptive-icon.png', adaptiveIconUrl),
        upload(firebaseFile, 'google-services.json', firebaseConfigUrl),
      ]);

      const supabase = createClient();
      const payload: TenantAppInsert = {
        tenant_id: initial.tenantId,
        app_name: appName.trim(),
        package_name: packageName.trim(),
        scheme: scheme.trim(),
        version: version.trim() || '0.1.0',
        primary_color: primaryColor,
        splash_background: splashBackground,
        adaptive_background: adaptiveBackground,
        eas_profile: easProfile.trim(),
        is_enabled: isEnabled,
        icon_url: nextIcon,
        splash_url: nextSplash,
        adaptive_icon_url: nextAdaptive,
        firebase_config_url: nextFirebase,
      };

      const { error: saveError } = await supabase
        .from('tenant_apps')
        .upsert(payload, { onConflict: 'tenant_id' });

      if (saveError) {
        setError(saveError.message);
        return;
      }

      setIconUrl(nextIcon);
      setSplashUrl(nextSplash);
      setAdaptiveIconUrl(nextAdaptive);
      setFirebaseConfigUrl(nextFirebase);
      setIconFile(null);
      setSplashFile(null);
      setAdaptiveFile(null);
      setFirebaseFile(null);
      setMessage('App branding saved. It applies to the next APK build.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save app branding');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl space-y-6">
      <section className="space-y-4 rounded border p-4">
        <h2 className="text-lg font-medium">Identity</h2>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-sm font-medium">App name</label>
            <input
              type="text"
              required
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              className="w-full rounded border px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Version</label>
            <input
              type="text"
              required
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="w-full rounded border px-3 py-2"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Android package</label>
            <input
              type="text"
              required
              value={packageName}
              onChange={(e) => setPackageName(e.target.value)}
              className="w-full rounded border px-3 py-2 font-mono text-sm"
            />
            <p className="mt-1 text-xs text-neutral-500">Format: app.kickoff.&lt;club&gt;</p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Deep-link scheme</label>
            <input
              type="text"
              required
              value={scheme}
              onChange={(e) => setScheme(e.target.value)}
              className="w-full rounded border px-3 py-2 font-mono text-sm"
            />
            <p className="mt-1 text-xs text-neutral-500">
              Used as {scheme || 'scheme'}:// links
            </p>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">EAS build profile</label>
          <input
            type="text"
            required
            value={easProfile}
            onChange={(e) => setEasProfile(e.target.value)}
            className="w-full rounded border px-3 py-2 font-mono text-sm"
          />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={(e) => setIsEnabled(e.target.checked)}
          />
          App enabled for builds
        </label>
      </section>

      <section className="space-y-4 rounded border p-4">
        <h2 className="text-lg font-medium">Colours</h2>
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Primary', value: primaryColor, set: setPrimaryColor },
            { label: 'Splash background', value: splashBackground, set: setSplashBackground },
            { label: 'Adaptive icon background', value: adaptiveBackground, set: setAdaptiveBackground },
          ].map((field) => (
            <div key={field.label}>
              <label className="mb-1 block text-sm font-medium">{field.label}</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={field.value}
                  onChange={(e) => field.set(e.target.value)}
                  className="h-9 w-10 rounded border"
                />
                <input
                  type="text"
                  value={field.value}
                  onChange={(e) => field.set(e.target.value)}
                  className="w-full rounded border px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4 rounded border p-4">
        <h2 className="text-lg font-medium">Assets</h2>
        <p className="text-sm text-neutral-600">
          Uploads go to the public <code>branding</code> bucket. Leave a field empty to keep
          the current file.
        </p>

        <div className="grid grid-cols-2 gap-4">
          <AssetField
            label="App icon (1024×1024 PNG)"
            accept="image/png,image/jpeg,image/webp"
            current={iconUrl}
            onChange={setIconFile}
          />
          <AssetField
            label="Splash image (PNG)"
            accept="image/png,image/jpeg,image/webp"
            current={splashUrl}
            onChange={setSplashFile}
          />
          <AssetField
            label="Adaptive icon foreground (PNG)"
            accept="image/png,image/jpeg,image/webp"
            current={adaptiveIconUrl}
            onChange={setAdaptiveFile}
          />
          <AssetField
            label="google-services.json"
            accept="application/json"
            current={firebaseConfigUrl}
            onChange={setFirebaseFile}
          />
        </div>
      </section>

      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded bg-green-50 p-3 text-sm text-green-800">{message}</p>}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={loading || !canSubmit}
          className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {loading ? 'Saving…' : 'Save branding'}
        </button>
        <span className="text-xs text-neutral-500">
          Next: build the APK from this configuration.
        </span>
      </div>
    </form>
  );
}

function AssetField({
  label,
  accept,
  current,
  onChange,
}: {
  label: string;
  accept: string;
  current: string | null;
  onChange: (file: File | null) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium">{label}</label>
      <input
        type="file"
        accept={accept}
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        className="block w-full text-sm"
      />
      {current ? (
        <a
          href={current}
          target="_blank"
          rel="noreferrer"
          className="mt-1 block truncate text-xs text-blue-700 hover:underline"
        >
          Current file
        </a>
      ) : (
        <p className="mt-1 text-xs text-neutral-500">Using the KickOff default</p>
      )}
    </div>
  );
}
