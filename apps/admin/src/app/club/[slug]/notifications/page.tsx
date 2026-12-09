import { notFound, redirect } from 'next/navigation';
import { BroadcastForm } from '@/components/broadcast-form';
import { createClient } from '@/lib/supabase/server';

export default async function ClubNotificationsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id,name,slug')
    .eq('slug', slug)
    .maybeSingle();

  if (!tenant) notFound();

  const { data: capabilities, error } = await supabase.rpc('get_my_tenant_capabilities', {
    p_tenant_id: tenant.id,
  });

  if (error || !Array.isArray(capabilities) || !capabilities.includes('SEND_PUSH')) {
    redirect('/unauthorized');
  }

  const { count } = await supabase
    .from('devices')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenant.id)
    .eq('is_active', true);

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Push notifications</h1>
        <p className="text-sm text-slate-500">
          Send a broadcast to {tenant.name}. Only this club&apos;s devices receive it.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {count ?? 0} active device{(count ?? 0) === 1 ? '' : 's'}
        </p>
      </div>

      <BroadcastForm tenantId={tenant.id} />
    </main>
  );
}
