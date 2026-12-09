import { redirect } from 'next/navigation';
import { clubCssVariables, platformTheme, type PlatformMeResponse } from '@kickoff/shared';
import type { CSSProperties } from 'react';
import { DashboardShell } from '@/components/dashboard-shell';
import type { NavItem } from '@/components/portal-nav';
import { createClient } from '@/lib/supabase/server';

const platformNavItems: NavItem[] = [
  { href: '/platform', label: 'Overview', exact: true, icon: 'dashboard', section: 'Platform' },
  { href: '/platform/tenants', label: 'Onboard & Clubs', icon: 'users', section: 'Platform' },
  { href: '/platform/apps', label: 'Club Apps', icon: 'smartphone', section: 'Platform' },
];

export default async function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    redirect('/login?next=/platform');
  }

  const res = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/platform-me`,
    {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
      },
      cache: 'no-store',
    },
  );

  if (res.status === 401) redirect('/login?next=/platform');
  if (!res.ok) redirect('/unauthorized');

  const me: PlatformMeResponse = await res.json();

  return (
    <DashboardShell
      brandTitle="KickOff Platform"
      brandSubtitle="Platform Console"
      role={me.role}
      userEmail={me.email ?? session.user.email ?? ''}
      navItems={platformNavItems}
      accentStyle={clubCssVariables(platformTheme) as CSSProperties}
    >
      {children}
    </DashboardShell>
  );
}
