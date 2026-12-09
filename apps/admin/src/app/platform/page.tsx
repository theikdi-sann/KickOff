import Link from 'next/link';
import {
  Building2,
  CheckCircle2,
  Clock3,
  Smartphone,
  XCircle,
} from 'lucide-react';
import {
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  StatCard,
} from '@/components/ui';
import { BuildStatusBadge } from '@/components/build-status-badge';
import { createClient } from '@/lib/supabase/server';

interface TenantAppRow {
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  app_id: string | null;
  app_name: string | null;
  is_enabled: boolean | null;
}

interface BuildRow {
  id: string;
  tenant_id: string;
  status: string;
  version: string | null;
  apk_url: string | null;
  error_message: string | null;
  created_at: string;
}

export default async function PlatformPage() {
  const supabase = await createClient();

  const [{ data: appData, error: appError }, { data: buildData }] = await Promise.all([
    supabase.rpc('platform_list_tenant_apps'),
    supabase
      .from('app_builds')
      .select('id,tenant_id,status,version,apk_url,error_message,created_at')
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  const rows = (appData ?? []) as unknown as TenantAppRow[];
  const builds = (buildData ?? []) as BuildRow[];
  const tenantNames = new Map(rows.map((row) => [row.tenant_id, row.tenant_name]));

  const configured = rows.filter((row) => row.app_id).length;
  const activeBuilds = builds.filter(
    (build) => build.status === 'QUEUED' || build.status === 'RUNNING',
  ).length;
  const succeeded = builds.filter((build) => build.status === 'SUCCEEDED').length;
  const failed = builds.filter((build) => build.status === 'FAILED').length;

  return (
    <main className="space-y-6">
      <PageHeader
        title="Platform overview"
        description="Clubs, app configuration and the latest APK builds."
        actions={
          <Link href="/platform/apps" className="btn-primary">
            <Smartphone className="h-4 w-4" />
            Club apps
          </Link>
        }
      />

      {appError ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {appError.message.includes('Forbidden')
            ? 'Your platform role can see builds but cannot manage club apps.'
            : appError.message}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Clubs"
          value={rows.length}
          hint="Active and onboarded"
          icon={<Building2 className="h-4 w-4" />}
        />
        <StatCard
          label="Apps configured"
          value={configured}
          hint={`${rows.length - configured} not configured`}
          icon={<Smartphone className="h-4 w-4" />}
          tone="info"
        />
        <StatCard
          label="Builds active"
          value={activeBuilds}
          hint="Queued or running"
          icon={<Clock3 className="h-4 w-4" />}
          tone="warning"
        />
        <StatCard
          label="Builds succeeded"
          value={succeeded}
          hint={`${failed} failed in the last ${builds.length} builds`}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
      </div>

      <Card>
        <CardHeader
          title="Recent APK builds"
          description="Queued builds are picked up by the build worker."
          action={
            <Link href="/platform/apps" className="text-sm font-semibold text-pitch hover:underline">
              Manage apps
            </Link>
          }
        />
        {builds.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<Smartphone className="h-5 w-5" />}
              title="No builds yet"
              description="Configure a club app, then queue its first APK build."
            />
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Club</th>
                  <th>Status</th>
                  <th>Version</th>
                  <th>Created</th>
                  <th className="text-right">Artifact</th>
                </tr>
              </thead>
              <tbody>
                {builds.slice(0, 8).map((build) => (
                  <tr key={build.id}>
                    <td>
                      <p className="font-semibold text-slate-900">
                        {tenantNames.get(build.tenant_id) ?? build.tenant_id.slice(0, 8)}
                      </p>
                      <p className="font-mono text-[11px] text-slate-400">
                        {build.tenant_id.slice(0, 8)}
                      </p>
                    </td>
                    <td>
                      <BuildStatusBadge status={build.status} />
                    </td>
                    <td className="text-slate-600">{build.version ?? '—'}</td>
                    <td className="text-slate-500">
                      {new Date(build.created_at).toLocaleString()}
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
                      ) : build.status === 'FAILED' ? (
                        <span className="inline-flex items-center gap-1 text-xs text-red-700">
                          <XCircle className="h-3.5 w-3.5" />
                          Failed
                        </span>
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
