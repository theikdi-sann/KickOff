import Link from 'next/link';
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
  is_enabled: boolean | null;
  app_updated_at: string | null;
}

export default async function PlatformAppsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('platform_list_tenant_apps');

  if (error) {
    return (
      <main className="space-y-3">
        <h1 className="text-2xl font-semibold">Club Apps</h1>
        <p className="rounded bg-red-50 p-3 text-sm text-red-700">
          {error.message.includes('Forbidden')
            ? 'Your platform role cannot manage club apps.'
            : error.message}
        </p>
      </main>
    );
  }

  const rows = (data ?? []) as unknown as TenantAppRow[];

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Club Apps</h1>
        <p className="text-sm text-neutral-600">
          Per-club Android branding used by the APK build worker.
        </p>
      </div>

      <div className="overflow-hidden rounded border">
        <table className="w-full text-sm">
          <thead className="bg-neutral-50 text-left">
            <tr>
              <th className="px-4 py-2 font-medium">Club</th>
              <th className="px-4 py-2 font-medium">App</th>
              <th className="px-4 py-2 font-medium">Package</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => (
              <tr key={row.tenant_id}>
                <td className="px-4 py-3">
                  <div className="font-medium">{row.tenant_name}</div>
                  <div className="text-xs text-neutral-500">{row.tenant_slug}</div>
                </td>
                <td className="px-4 py-3">{row.app_name ?? '—'}</td>
                <td className="px-4 py-3 font-mono text-xs">{row.package_name ?? '—'}</td>
                <td className="px-4 py-3">
                  {row.app_id ? (
                    row.is_enabled ? (
                      <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-800">
                        Enabled
                      </span>
                    ) : (
                      <span className="rounded bg-neutral-200 px-2 py-0.5 text-xs text-neutral-700">
                        Disabled
                      </span>
                    )
                  ) : (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
                      Not configured
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/platform/apps/${row.tenant_id}`}
                    className="text-sm font-medium text-blue-700 hover:underline"
                  >
                    Configure
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-neutral-500">
                  No clubs yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
