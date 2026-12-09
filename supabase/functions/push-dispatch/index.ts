import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { log } from '../_shared/log.ts';
import { drainPushQueue } from '../_shared/push.ts';

/**
 * Drains queued scheduled messages (match reminders).
 *
 * Called by pg_cron through pg_net with `x-push-secret`, because Postgres has
 * no Supabase JWT. JWT verification is disabled for this function in
 * `supabase/config.toml`.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  const expected = Deno.env.get('PUSH_DISPATCH_SECRET');
  if (!expected) {
    log.error('push-dispatch: PUSH_DISPATCH_SECRET is not set');
    return errorResponse('Push dispatch is not configured', 500);
  }

  if (req.headers.get('x-push-secret') !== expected) {
    return errorResponse('Unauthorized', 401);
  }

  const processed = await drainPushQueue(20);
  return jsonResponse({ processed });
});
