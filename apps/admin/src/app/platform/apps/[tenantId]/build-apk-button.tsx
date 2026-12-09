'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export function BuildApkButton({
  tenantId,
  appId,
  version,
  configured,
  enabled,
  active,
}: {
  tenantId: string;
  appId: string | null;
  version: string;
  configured: boolean;
  enabled: boolean;
  active: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const disabled = loading || !configured || !enabled || active;

  async function queueBuild() {
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setError('Session expired. Sign in again.');
        return;
      }

      const { error: insertError } = await supabase.from('app_builds').insert({
        tenant_id: tenantId,
        app_id: appId,
        version,
        requested_by: user.id,
        status: 'QUEUED',
      });

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setMessage('Build queued. The worker will pick it up shortly.');
      router.refresh();
    } catch {
      setError('Could not queue the build');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={queueBuild}
        disabled={disabled}
        className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {loading ? 'Queueing…' : active ? 'Build in progress' : 'Build APK'}
      </button>
      {!configured && (
        <p className="text-xs text-neutral-500">Save the app branding before building.</p>
      )}
      {configured && !enabled && (
        <p className="text-xs text-neutral-500">Enable the app before building.</p>
      )}
      {error && <p className="text-xs text-red-700">{error}</p>}
      {message && <p className="text-xs text-green-700">{message}</p>}
    </div>
  );
}
