'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function SetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
  // @supabase/ssr hardcodes flowType "pkce", but GoTrue invite/recovery
  // links are implicit-flow (#access_token). setSession is the only way
  // the browser client accepts these links.
  const params = new URLSearchParams(window.location.hash.slice(1));
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  const type = params.get('type');
  const errorDescription = params.get('error_description');

  if (errorDescription) {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time URL error hydration
    setError(errorDescription);
    return;
  }

  if (!access_token || !refresh_token || (type !== 'invite' && type !== 'recovery')) {
    setError('Invitation link is invalid or has expired. Ask an admin to resend it.');
    return;
  }

  const supabase = createClient();
  supabase.auth
    .setSession({ access_token, refresh_token })
    .then(({ data, error: sessionError }) => {
      window.history.replaceState(null, '', window.location.pathname);
      if (sessionError || !data.session) {
        setError('Invitation link is invalid or has expired. Ask an admin to resend it.');
      } else {
        setReady(true);
      }
    });
}, []);
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });

    setLoading(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    router.push('/login');
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center p-6">
      <h1 className="mb-6 text-2xl font-semibold">Set your password</h1>
      {!ready && !error && <p className="text-sm text-neutral-500">Verifying invite link...</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {ready && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            required
            minLength={8}
            placeholder="New password (min 8 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded bg-black px-4 py-2 text-white disabled:opacity-50"
          >
            {loading ? 'Saving...' : 'Save password'}
          </button>
        </form>
      )}
    </main>
  );
}
