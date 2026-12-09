import Link from 'next/link';
import { Smartphone } from 'lucide-react';
import { Badge, Card, EmptyState, PageHeader } from '@/components/ui';
import { createClient } from '@/lib/supabase/server';

interface TenantAppRow {
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  tenant_status: string;
  app_id: string | null;
  app_name: string | null;
  package_name: string | null;
  scheme: string | null;
  primary_color: string | null;
  is_enabled: boolean | null;
  app_updated_at: string | null;
}

export default async function PlatformAppsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('platform_list_tenant_apps');

  if (error) {
    return (
      <main className="space-y-6">
        <PageHeader title="Club Apps" description="Per-club Android branding and APK builds." />
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error.message.includes('Forbidden')
            ? 'Your platform role cannot manage club apps.'
            : error.message}
        </p>
      </main>
    );
  }

  const rows = (data ?? []) as unknown as TenantAppRow[];
  const configured = rows.filter((row) => row.app_id).length;

  return (
    <main className="space-y-6">
      <PageHeader
        title="Club Apps"
        description={`${rows.length} clubs · ${configured} with an app configuration.`}
        actions={
          <Link href="/platform/tenants" className="btn-ghost">
            Onboard a club
          </Link>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={<Smartphone className="h-5 w-5" />}
          title="No clubs yet"
          description="Onboard a club before configuring its Android app."
          action={
            <Link href="/platform/tenants" className="btn-primary">
              Onboard a club
            </Link>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Club</th>
                  <th>App</th>
                  <th>Package</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.tenant_id}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-8 w-8 shrink-0 rounded-xl border border-slate-200"
                          style={{ backgroundColor: row.primary_color ?? '#E2E8F0' }}
                        />
                        <div>
                          <p className="font-semibold text-slate-900">{row.tenant_name}</p>
                          <p className="text-xs text-slate-500">{row.tenant_slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="font-medium text-slate-700">{row.app_name ?? '—'}</td>
                    <td className="font-mono text-xs text-slate-500">
                      {row.package_name ?? '—'}
                    </td>
                    <td>
                      {row.app_id ? (
                        <Badge tone={row.is_enabled ? 'success' : 'neutral'}>
                          {row.is_enabled ? 'Enabled' : 'Disabled'}
                        </Badge>
                      ) : (
                        <Badge tone="warning">Not configured</Badge>
                      )}
                    </td>
                    <td className="text-right">
                      <Link
                        href={`/platform/apps/${row.tenant_id}`}
                        className="text-sm font-semibold text-pitch hover:underline"
                      >
                        Configure
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </main>
  );
}
