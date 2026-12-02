import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient, User } from '@supabase/supabase-js';

export function createAdminClient(): SupabaseClient {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    },
  );
}

export function createUserClient(authHeader: string | null): SupabaseClient | null {
  if (!authHeader?.startsWith('Bearer ')) return null;

  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    },
  );
}

export async function getAuthenticatedUser(req: Request): Promise<User | null> {
  const userClient = createUserClient(req.headers.get('Authorization'));
  if (!userClient) return null;

  const { data, error } = await userClient.auth.getUser();
  if (error || !data.user) return null;

  return data.user;
}