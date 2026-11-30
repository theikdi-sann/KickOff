'use client';

import { createBrowserClient } from '@supabase/ssr';

function requireEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY. Copy apps/admin/.env.local.example to .env.local.',
    );
  }
  return { url, anonKey };
}

/** Browser Supabase client (anon key only; RLS enforces access). */
export function createClient() {
  const { url, anonKey } = requireEnv();
  // No generated `Database` types yet — they return with the first
  // `supabase gen types` run against `supabase/migrations/0001_init.sql`.
  return createBrowserClient(url, anonKey);
}
