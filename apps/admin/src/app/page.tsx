import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export default async function HomePage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    redirect('/login');
  }

  // 1. Check if Platform Staff.
  // Redirects cannot be called inside the try block below: `redirect()` throws a
  // special NEXT_REDIRECT error that a regular catch would swallow.
  let platformOk = false;
  let platformUnauthorized = false;

  try {
    const platformRes = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/platform-me`,
      {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
        },
        cache: 'no-store',
      },
    );

    platformOk = platformRes.ok;
    platformUnauthorized = platformRes.status === 401;
  } catch {
    // Edge runtime unreachable: fall through to the club membership check.
  }

  if (platformUnauthorized) {
    redirect('/login');
  }

  if (platformOk) {
    redirect('/platform');
  }

  // 2. Otherwise check active Club Staff memberships
  const { data: memberships } = await supabase
    .from('staff')
    .select('tenant:tenants(id, name, slug)')
    .eq('profile_id', user.id)
    .eq('employment_status', 'ACTIVE');

  const clubs = (memberships ?? [])
    .map((m) => m.tenant)
    .filter((t): t is { id: string; name: string; slug: string } => Boolean(t));

  const [firstClub] = clubs;

  if (firstClub && clubs.length === 1) {
    redirect(`/club/${firstClub.slug}`);
  }

  if (clubs.length > 1) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
        <h1 className="mb-4 text-2xl font-semibold">Select a Club</h1>
        <ul className="space-y-2">
          {clubs.map((club) => (
            <li key={club.id}>
              <Link
                href={`/club/${club.slug}`}
                className="block rounded border p-3 hover:bg-neutral-50"
              >
                {club.name}
              </Link>
            </li>
          ))}
        </ul>
      </main>
    );
  }

  redirect('/unauthorized');
}
