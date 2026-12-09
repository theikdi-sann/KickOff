import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { PlatformMeResponse } from '@kickoff/shared';
import { NavItem, PortalNav } from '@/components/portal-nav';
import { SignOutButton } from '@/components/sign-out-button';

const platformNavItems: NavItem[] = [
  { href: '/platform', label: 'Overview', exact: true },
  { href: '/platform/tenants', label: 'Onboard & Clubs' },
  { href: '/platform/apps', label: 'Club Apps' },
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
    <div className="flex min-h-screen">
      <aside className="flex w-56 flex-col justify-between border-r bg-neutral-50 p-4">
        <div className="space-y-6">
          <div>
            <div className="font-semibold">Kick Off Platform</div>
            <div className="text-xs text-neutral-500">{me.role}</div>
          </div>
          <PortalNav items={platformNavItems} />
        </div>
        <div className="space-y-2 border-t pt-4">
          <div className="truncate text-xs text-neutral-600">{me.email}</div>
          <SignOutButton />
        </div>
      </aside>
      <div className="flex-1 p-6">{children}</div>
    </div>
  );
}
