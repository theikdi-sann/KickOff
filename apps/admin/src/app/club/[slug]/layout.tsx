import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export default async function ClubLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=/club/${slug}`);
  }

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, name, slug')
    .eq('slug', slug)
    .maybeSingle();

  if (!tenant) {
    notFound();
  }

  const { data: capabilities, error } = await supabase.rpc(
    'get_my_tenant_capabilities',
    { p_tenant_id: tenant.id },
  );

  if (error || !capabilities || capabilities.length === 0) {
    redirect('/unauthorized');
  }

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b px-6 py-3">
        <span className="font-semibold">{tenant.name}</span>
        <span className="text-xs text-neutral-500">
          {capabilities.length} capabilities
        </span>
      </header>
      <div className="p-6">{children}</div>
    </div>
  );
}
