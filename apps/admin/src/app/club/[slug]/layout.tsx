import { notFound, redirect } from 'next/navigation';
import { clubCssVariablesFor } from '@kickoff/shared';
import type { CSSProperties } from 'react';
import { DashboardShell } from '@/components/dashboard-shell';
import type { NavItem } from '@/components/portal-nav';
import { canViewClubOverview } from '@/lib/capabilities';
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
    .select('id, name, slug, primary_color')
    .eq('slug', slug)
    .maybeSingle();

  if (!tenant) {
    notFound();
  }

  const { data: capabilities, error } = await supabase.rpc('get_my_tenant_capabilities', {
    p_tenant_id: tenant.id,
  });

  if (error || !capabilities || capabilities.length === 0) {
    redirect('/unauthorized');
  }

  const { data: tenantApp } = await supabase
    .from('tenant_apps')
    .select('primary_color')
    .eq('tenant_id', tenant.id)
    .maybeSingle();

  const accent = tenantApp?.primary_color ?? tenant.primary_color;

  const has = (...codes: (typeof capabilities)[number][]) =>
    codes.some((code) => capabilities.includes(code));

  // Gate-only staff land straight on check-in. Overview exposes revenue,
  // orders and staffing, so it is limited to back-office capabilities.
  const canViewOverview = canViewClubOverview(capabilities);

  const base = `/club/${slug}`;
  const clubNavItems: NavItem[] = [
    ...(canViewOverview
      ? [{ href: base, label: 'Overview', exact: true, icon: 'dashboard' as const, section: 'Club' }]
      : []),
    ...(has('MANAGE_STAFF')
      ? [{ href: `${base}/staff`, label: 'Staff & Roles', icon: 'users' as const, section: 'Club' }]
      : []),
    ...(has('MANAGE_VENUES', 'MANAGE_GATES')
      ? [
          {
            href: `${base}/venues`,
            label: 'Venues & Gates',
            icon: 'map-pin' as const,
            section: 'Club',
          },
        ]
      : []),
    ...(has('MANAGE_MATCHES')
      ? [{ href: `${base}/matches`, label: 'Matches', icon: 'trophy' as const, section: 'Club' }]
      : []),
    ...(has('VIEW_ORDERS')
      ? [{ href: `${base}/orders`, label: 'Orders', icon: 'receipt' as const, section: 'Club' }]
      : []),
    ...(has('MANAGE_PAYMENTS')
      ? [
          {
            href: `${base}/payments`,
            label: 'Payments',
            icon: 'credit-card' as const,
            section: 'Club',
          },
        ]
      : []),
    ...(has('SEND_PUSH')
      ? [
          {
            href: `${base}/notifications`,
            label: 'Notifications',
            icon: 'bell' as const,
            section: 'Club',
          },
        ]
      : []),
    ...(has('SCAN_TICKETS', 'OVERRIDE_CHECKIN')
      ? [
          {
            href: `${base}/checkin`,
            label: 'Gate Check-In',
            icon: 'scan' as const,
            section: 'Club',
          },
        ]
      : []),
  ];

  return (
    <DashboardShell
      brandTitle={tenant.name}
      brandSubtitle="Club Portal"
      role="Club dashboard"
      userEmail={user.email ?? ''}
      navItems={clubNavItems}
      accentStyle={clubCssVariablesFor(accent) as CSSProperties}
    >
      {children}
    </DashboardShell>
  );
}
