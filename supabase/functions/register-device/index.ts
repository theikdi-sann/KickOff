import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { RegisterDeviceInputSchema } from '../_shared/dto/push.ts';
import { log } from '../_shared/log.ts';
import { createAdminClient, getAuthenticatedUser } from '../_shared/supabase.ts';

/**
 * Registers an Expo push token for the signed-in user, scoped to one club.
 * A device token can only receive pushes for the tenant it was registered on.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('Unauthorized', 401);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return errorResponse('Invalid JSON body', 400);
  }

  const parsed = RegisterDeviceInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse('Validation failed', 400, parsed.error.flatten().fieldErrors);
  }

  const admin = createAdminClient();
  const tenantQuery = admin
    .from('tenants')
    .select('id,status')
    .eq(parsed.data.tenantId ? 'id' : 'slug', parsed.data.tenantId ?? parsed.data.slug ?? '')
    .maybeSingle();

  const { data: tenant, error: tenantError } = await tenantQuery;
  if (tenantError) {
    log.error('register-device: tenant lookup failed', tenantError);
    return errorResponse('Failed to load club', 500);
  }
  if (!tenant || tenant.status !== 'ACTIVE') {
    return errorResponse('Club not found', 404);
  }

  const [{ data: fan }, { data: staff }] = await Promise.all([
    admin
      .from('fans')
      .select('id')
      .eq('tenant_id', tenant.id)
      .eq('profile_id', user.id)
      .eq('status', 'ACTIVE')
      .maybeSingle(),
    admin
      .from('staff')
      .select('id')
      .eq('tenant_id', tenant.id)
      .eq('profile_id', user.id)
      .eq('employment_status', 'ACTIVE')
      .maybeSingle(),
  ]);

  if (!fan && !staff) {
    return errorResponse('Join this club before enabling notifications', 403);
  }

  const { data: device, error: upsertError } = await admin
    .from('devices')
    .upsert(
      {
        tenant_id: tenant.id,
        profile_id: user.id,
        expo_push_token: parsed.data.expoPushToken,
        platform: parsed.data.platform,
        locale: parsed.data.locale,
        app_version: parsed.data.appVersion ?? null,
        is_active: true,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'tenant_id,expo_push_token' },
    )
    .select('id')
    .maybeSingle();

  if (upsertError) {
    log.error('register-device: upsert failed', upsertError);
    return errorResponse('Failed to register device', 500);
  }

  return jsonResponse({ ok: true, deviceId: device?.id ?? null, tenantId: tenant.id });
});
