import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { PlatformMeResponse } from '@kickoff/shared';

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
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      },
      cache: 'no-store',
    },
  );

  if (res.status === 401) redirect('/login?next=/platform');
  if (!res.ok) redirect('/unauthorized');

  const me: PlatformMeResponse = await res.json();

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b px-6 py-3">
        <span className="font-semibold">Kick Off Platform</span>
        <span className="text-sm text-neutral-600">
          {me.email} ({me.role})
        </span>
      </header>
      <div className="p-6">{children}</div>
    </div>
  );
}
