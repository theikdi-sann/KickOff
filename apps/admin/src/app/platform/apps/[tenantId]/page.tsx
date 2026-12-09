import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AppBrandingForm, type TenantAppRecord } from './app-branding-form';
import { BuildApkButton } from './build-apk-button';
import { BroadcastForm } from './broadcast-form';

interface TenantAppRow {
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  app_id: string | null;
  app_name: string | null;
  package_name: string | null;
  scheme: string | null;
  version: string | null;
  primary_color: string | null;
  splash_background: string | null;
  adaptive_background: string | null;
  icon_url: string | null;
  splash_url: string | null;
  adaptive_icon_url: string | null;
  firebase_config_url: string | null;
  eas_profile: string | null;
  is_enabled: boolean | null;
}

interface BuildRow {
  id: string;
  status: string;
  version: string | null;
  eas_build_id: string | null;
  apk_url: string | null;
  error_message: string | null;
  created_at: string;
}

export default async function PlatformAppPage({
  params,
}: {
  params: Promise<{ tenantId: string }>;
}) {
  const { tenantId } = await params;
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('platform_list_tenant_apps');
  if (error) {
    return (
      <main className="space-y-3">
        <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error.message}</p>
      </main>
    );
  }

  const rows = (data ?? []) as unknown as TenantAppRow[];
  const row = rows.find((candidate) => candidate.tenant_id === tenantId);
  if (!row) notFound();

  const { data: buildData } = await supabase
    .from('app_builds')
    .select('id,status,version,eas_build_id,apk_url,error_message,created_at')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(10);

  const builds = (buildData ?? []) as BuildRow[];

  const { count: deviceCount } = await supabase
    .from('devices')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId);

  const initial: TenantAppRecord = {
    tenantId: row.tenant_id,
    tenantName: row.tenant_name,
    tenantSlug: row.tenant_slug,
    appName: row.app_name,
    packageName: row.package_name,
    scheme: row.scheme,
    version: row.version,
    primaryColor: row.primary_color,
    splashBackground: row.splash_background,
    adaptiveBackground: row.adaptive_background,
    iconUrl: row.icon_url,
    splashUrl: row.splash_url,
    adaptiveIconUrl: row.adaptive_icon_url,
    firebaseConfigUrl: row.firebase_config_url,
    easProfile: row.eas_profile,
    isEnabled: row.is_enabled ?? true,
  };

  return (
    <main className="space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Link
            href="/platform/apps"
            className="text-sm text-neutral-500 hover:underline"
          >
            ← Club Apps
          </Link>
          <h1 className="mt-1 text-2xl font-semibold">{row.tenant_name}</h1>
          <p className="text-sm text-neutral-600">
            {row.app_name
              ? 'Edit the branding used by this club’s Android build.'
              : 'This club has no app configuration yet.'}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            {deviceCount ?? 0} registered push device{(deviceCount ?? 0) === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      <AppBrandingForm initial={initial} />

      <BroadcastForm tenantId={row.tenant_id} />

      <section className="max-w-3xl space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-medium">Build history</h2>
            <p className="text-sm text-neutral-600">
              Queued builds are picked up by the local build worker.
            </p>
          </div>
          <BuildApkButton
            tenantId={row.tenant_id}
            appId={row.app_id}
            version={row.version ?? '0.1.0'}
            configured={Boolean(row.app_id)}
            enabled={row.is_enabled ?? true}
            active={builds.some(
              (build) => build.status === 'QUEUED' || build.status === 'RUNNING',
            )}
          />
        </div>

        <div className="overflow-hidden rounded border">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-left">
              <tr>
                <th className="px-4 py-2 font-medium">Created</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Version</th>
                <th className="px-4 py-2 font-medium">Artifact</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {builds.map((build) => (
                <tr key={build.id}>
                  <td className="px-4 py-3 text-neutral-600">
                    {new Date(build.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs">
                      {build.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">{build.version ?? '—'}</td>
                  <td className="px-4 py-3">
                    {build.apk_url ? (
                      <a
                        href={build.apk_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-700 hover:underline"
                      >
                        Download APK
                      </a>
                    ) : build.error_message ? (
                      <span className="text-xs text-red-700">{build.error_message}</span>
                    ) : (
                      <span className="text-neutral-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {builds.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-neutral-500">
                    No builds yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
