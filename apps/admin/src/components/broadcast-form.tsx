'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

interface PushResponse {
  sent: number;
  failed: number;
  skipped: boolean;
  error?: string;
}

export function BroadcastForm({ tenantId }: { tenantId: string }) {
  const [titleEn, setTitleEn] = useState('');
  const [titleTh, setTitleTh] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [bodyTh, setBodyTh] = useState('');
  const [audience, setAudience] = useState<'FAN' | 'STAFF' | 'ALL'>('FAN');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    if (!titleEn.trim() || !titleTh.trim() || !bodyEn.trim() || !bodyTh.trim()) {
      setError('Fill in both English and Thai copy.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setError('Session expired. Sign in again.');
        return;
      }

      const res = await fetch(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/send-push`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tenantId,
            audience,
            titleEn: titleEn.trim(),
            titleTh: titleTh.trim(),
            bodyEn: bodyEn.trim(),
            bodyTh: bodyTh.trim(),
          }),
        },
      );

      const body = (await res.json()) as PushResponse;
      if (!res.ok) {
        setError(body.error ?? 'Failed to send the broadcast');
        return;
      }

      setMessage(
        body.skipped
          ? 'This broadcast was already sent.'
          : `Sent to ${body.sent} device${body.sent === 1 ? '' : 's'}${
              body.failed ? `, ${body.failed} failed` : ''
            }.`,
      );
      setTitleEn('');
      setTitleTh('');
      setBodyEn('');
      setBodyTh('');
    } catch {
      setError('Network error while sending the broadcast');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={send} className="panel max-w-3xl space-y-5 p-5">
      <div>
        <h2 className="text-base font-semibold text-slate-900">Send a push notification</h2>
        <p className="mt-1 text-sm text-slate-500">
          English and Thai are sent per device language. Only this club&apos;s devices receive it.
        </p>
      </div>

      <div>
        <label className="label">Audience</label>
        <select
          value={audience}
          onChange={(e) => setAudience(e.target.value as 'FAN' | 'STAFF' | 'ALL')}
          className="input max-w-xs"
        >
          <option value="FAN">Fans</option>
          <option value="STAFF">Club staff</option>
          <option value="ALL">Everyone with the app</option>
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Title (English)</label>
          <input
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            maxLength={120}
            className="input"
          />
        </div>
        <div>
          <label className="label">Title (Thai)</label>
          <input
            value={titleTh}
            onChange={(e) => setTitleTh(e.target.value)}
            maxLength={120}
            className="input"
          />
        </div>
        <div>
          <label className="label">Message (English)</label>
          <textarea
            value={bodyEn}
            onChange={(e) => setBodyEn(e.target.value)}
            maxLength={500}
            rows={3}
            className="input"
          />
        </div>
        <div>
          <label className="label">Message (Thai)</label>
          <textarea
            value={bodyTh}
            onChange={(e) => setBodyTh(e.target.value)}
            maxLength={500}
            rows={3}
            className="input"
          />
        </div>
      </div>

      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}

      <button
        type="submit"
        disabled={loading}
        className="btn-primary"
      >
        {loading ? 'Sending…' : 'Send broadcast'}
      </button>
    </form>
  );
}
