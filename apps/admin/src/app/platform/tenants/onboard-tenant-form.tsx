'use client';

import { useState } from 'react';
import { OnboardTenantInputSchema, type OnboardTenantResponse } from '@functions/_shared/dto/onboard-tenant';
import { createClient } from '@/lib/supabase/client';

export function OnboardTenantForm() {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [currency, setCurrency] = useState('THB');
  const [locale, setLocale] = useState('th-TH');
  const [timezone, setTimezone] = useState('Asia/Bangkok');
  const [contactEmail, setContactEmail] = useState('');
  const [applicationFeeBps, setApplicationFeeBps] = useState('250');

  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerFullName, setOwnerFullName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [result, setResult] = useState<OnboardTenantResponse | null>(null);

  function handleNameChange(value: string) {
    setName(value);
    // Auto-generate slug if user hasn't manually diverged
    setSlug(
      value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, ''),
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setResult(null);

    const parsed = OnboardTenantInputSchema.safeParse({
      name,
      slug,
      currency,
      locale,
      timezone,
      contactEmail: contactEmail.trim() || undefined,
      applicationFeeBps: Number(applicationFeeBps),
      ownerEmail,
      ownerFullName,
      ownerPhone,
    });

    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setError('Session expired. Please sign in again.');
        return;
      }

      const res = await fetch(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/onboard-tenant`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(parsed.data),
        },
      );

      const body = await res.json();

      if (!res.ok) {
        setError(body.error ?? 'Failed to onboard tenant');
        if (body.details) setFieldErrors(body.details);
        return;
      }

      setResult(body as OnboardTenantResponse);
      setName('');
      setSlug('');
      setContactEmail('');
      setOwnerEmail('');
      setOwnerFullName('');
      setOwnerPhone('');
    } catch {
      setError('Network error while calling onboard-tenant');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-xl space-y-6">
      <section className="space-y-4 rounded border p-4">
        <h2 className="text-lg font-medium">Club Details</h2>

        <div>
          <label className="mb-1 block text-sm font-medium">Club Name</label>
          <input
            type="text"
            required
            placeholder="Buriram United FC"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
          {fieldErrors.name && <p className="mt-1 text-xs text-red-600">{fieldErrors.name[0]}</p>}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Slug</label>
            <input
              type="text"
              required
              placeholder="buriram-united"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="w-full rounded border px-3 py-2"
            />
            {fieldErrors.slug && <p className="mt-1 text-xs text-red-600">{fieldErrors.slug[0]}</p>}
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Currency (ISO)</label>
            <input
              type="text"
              required
              maxLength={3}
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              className="w-full rounded border px-3 py-2"
            />
            {fieldErrors.currency && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.currency[0]}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Locale</label>
            <input
              type="text"
              required
              value={locale}
              onChange={(e) => setLocale(e.target.value)}
              className="w-full rounded border px-3 py-2"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Timezone</label>
            <input
              type="text"
              required
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded border px-3 py-2"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Fee (bps)</label>
            <input
              type="number"
              min={0}
              max={10000}
              required
              value={applicationFeeBps}
              onChange={(e) => setApplicationFeeBps(e.target.value)}
              className="w-full rounded border px-3 py-2"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Contact Email (optional)</label>
          <input
            type="email"
            placeholder="tickets@club.com"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
        </div>
      </section>

      <section className="space-y-4 rounded border p-4">
        <h2 className="text-lg font-medium">Initial Club Owner</h2>

        <div>
          <label className="mb-1 block text-sm font-medium">Owner Full Name</label>
          <input
            type="text"
            required
            placeholder="Somchai Jaidee"
            value={ownerFullName}
            onChange={(e) => setOwnerFullName(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
          {fieldErrors.ownerFullName && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.ownerFullName[0]}</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Owner Email</label>
            <input
              type="email"
              required
              placeholder="owner@club.local"
              value={ownerEmail}
              onChange={(e) => setOwnerEmail(e.target.value)}
              className="w-full rounded border px-3 py-2"
            />
            {fieldErrors.ownerEmail && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.ownerEmail[0]}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Owner Phone</label>
            <input
              type="tel"
              required
              placeholder="+66812345678"
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value)}
              className="w-full rounded border px-3 py-2"
            />
            {fieldErrors.ownerPhone && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.ownerPhone[0]}</p>
            )}
          </div>
        </div>
      </section>

      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {result && (
        <div className="space-y-2 rounded bg-green-50 p-3 text-sm text-green-800">
          <p>
            Onboarded <strong>{result.slug}</strong> (Tenant ID:{' '}
            <code>{result.tenantId}</code>).
          </p>
          {result.invitedNewUser ? (
            result.ownerSetupLink ? (
              <div>
                <p>Send this one-time setup link to the club owner:</p>
                <a
                  href={result.ownerSetupLink}
                  target="_blank"
                  rel="noreferrer"
                  className="break-all underline"
                >
                  {result.ownerSetupLink}
                </a>
              </div>
            ) : (
              <p>Owner account created, but no setup link was returned.</p>
            )
          ) : (
            <p>Existing user was assigned as Club Owner.</p>
          )}
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="rounded bg-black px-5 py-2 text-white disabled:opacity-50"
      >
        {loading ? 'Onboarding...' : 'Onboard Club'}
      </button>
    </form>
  );
}