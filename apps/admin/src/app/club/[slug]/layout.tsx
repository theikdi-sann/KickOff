import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { NavItem, PortalNav } from '@/components/portal-nav';
import { SignOutButton } from '@/components/sign-out-button';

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
  const has = (...codes: (typeof capabilities)[number][]) =>
    codes.some((c) => capabilities.includes(c));
  const base = `/club/${slug}`;

  const clubNavItems: NavItem[] = [
    { href: base, label: 'Overview', exact: true },
    ...(has('MANAGE_STAFF') ? [{ href: `${base}/staff`, label: 'Staff & Roles' }] : []),
    ...(has('MANAGE_VENUES', 'MANAGE_GATES')
      ? [{ href: `${base}/venues`, label: 'Venues & Gates' }]
      : []),
    ...(has('MANAGE_MATCHES') ? [{ href: `${base}/matches`, label: 'Matches' }] : []),
    ...(has('VIEW_ORDERS') ? [{ href: `${base}/orders`, label: 'Orders' }] : []),
    ...(has('MANAGE_PAYMENTS') ? [{ href: `${base}/payments`, label: 'Payments' }] : []),
    ...(has('SEND_PUSH') ? [{ href: `${base}/notifications`, label: 'Notifications' }] : []),
    ...(has('SCAN_TICKETS', 'OVERRIDE_CHECKIN')
      ? [{ href: `${base}/checkin`, label: 'Gate Check-In' }]
      : []),
  ];

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-56 flex-col justify-between border-r bg-neutral-50 p-4">
        <div className="space-y-6">
          <div>
            <div className="font-semibold">{tenant.name}</div>
            <div className="text-xs text-neutral-500">
              {capabilities.length} capabilities
            </div>
          </div>
          <PortalNav items={clubNavItems} />
        </div>
        <div className="space-y-2 border-t pt-4">
          <div className="truncate text-xs text-neutral-600">{user.email}</div>
          <SignOutButton />
        </div>
      </aside>
      <div className="flex-1 p-6">{children}</div>
    </div>
  );
}
