import Link from 'next/link';
import { Building2, Smartphone } from 'lucide-react';
import { Badge, Card, CardHeader, EmptyState, PageHeader } from '@/components/ui';
import { createClient } from '@/lib/supabase/server';
import { OnboardTenantForm } from './onboard-tenant-form';

interface TenantAppRow {
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  tenant_status: string;
  app_id: string | null;
  is_enabled: boolean | null;
}

export default async function PlatformTenantsPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc('platform_list_tenant_apps');
  const rows = (data ?? []) as unknown as TenantAppRow[];

  return (
    <main className="space-y-6">
      <PageHeader
        title="Onboard & Clubs"
        description="Create a club, assign its owner, and manage its app configuration."
      />

      <OnboardTenantForm />

      <Card>
        <CardHeader
          title="Existing clubs"
          description="Every club in the platform."
          action={
            <Link href="/platform/apps" className="text-sm font-semibold text-pitch hover:underline">
              Manage apps
            </Link>
          }
        />
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<Building2 className="h-5 w-5" />}
              title="No clubs yet"
              description="Onboard the first club with the form above."
            />
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Club</th>
                  <th>Status</th>
                  <th>App</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.tenant_id}>
                    <td>
                      <p className="font-semibold text-slate-900">{row.tenant_name}</p>
                      <p className="text-xs text-slate-500">{row.tenant_slug}</p>
                    </td>
                    <td>
                      <Badge tone={row.tenant_status === 'ACTIVE' ? 'success' : 'neutral'}>
                        {row.tenant_status}
                      </Badge>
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
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-pitch hover:underline"
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        App config
                      </Link>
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
