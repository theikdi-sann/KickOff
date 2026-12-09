import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2, Smartphone, XCircle } from 'lucide-react';
import {
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  StatCard,
} from '@/components/ui';
import { BuildStatusBadge } from '@/components/build-status-badge';
import { createClient } from '@/lib/supabase/server';
import { AppBrandingForm, type TenantAppRecord } from './app-branding-form';
import { BuildApkButton } from './build-apk-button';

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
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error.message}
        </p>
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
  const succeeded = builds.filter((build) => build.status === 'SUCCEEDED').length;
  const failed = builds.filter((build) => build.status === 'FAILED').length;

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
    <main className="space-y-6">
      <Link href="/platform/apps" className="text-sm font-medium text-slate-500 hover:underline">
        ← Club Apps
      </Link>

      <PageHeader
        title={row.tenant_name}
        description={
          row.app_name
            ? 'Edit the branding used by this club’s Android build.'
            : 'This club has no app configuration yet.'
        }
        actions={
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
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Recent builds"
          value={builds.length}
          hint="Last 10 builds"
          icon={<Smartphone className="h-4 w-4" />}
        />
        <StatCard
          label="Succeeded"
          value={succeeded}
          hint="APK ready to download"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <StatCard
          label="Failed"
          value={failed}
          hint="Check the build error"
          icon={<XCircle className="h-4 w-4" />}
          tone="warning"
        />
      </div>

      <AppBrandingForm initial={initial} />

      <Card>
        <CardHeader
          title="Build history"
          description="Queued builds are picked up by the local build worker."
        />
        {builds.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<Smartphone className="h-5 w-5" />}
              title="No builds yet"
              description="Save the branding, then queue the first APK."
            />
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Created</th>
                  <th>Status</th>
                  <th>Version</th>
                  <th>EAS build</th>
                  <th className="text-right">Artifact</th>
                </tr>
              </thead>
              <tbody>
                {builds.map((build) => (
                  <tr key={build.id}>
                    <td className="text-slate-500">
                      {new Date(build.created_at).toLocaleString()}
                    </td>
                    <td>
                      <BuildStatusBadge status={build.status} />
                    </td>
                    <td className="text-slate-600">{build.version ?? '—'}</td>
                    <td className="font-mono text-[11px] text-slate-400">
                      {build.eas_build_id ? build.eas_build_id.slice(0, 8) : '—'}
                    </td>
                    <td className="text-right">
                      {build.apk_url ? (
                        <a
                          href={build.apk_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-semibold text-pitch hover:underline"
                        >
                          Download APK
                        </a>
                      ) : build.error_message ? (
                        <span className="text-xs text-red-700">{build.error_message}</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </main>
  );
}
