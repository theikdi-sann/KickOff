import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { SendPushInputSchema } from '../_shared/dto/push.ts';
import { log } from '../_shared/log.ts';
import { sendPushMessage } from '../_shared/push.ts';
import { createAdminClient, getAuthenticatedUser } from '../_shared/supabase.ts';

/**
 * Platform-only broadcast to one club. Never addresses a global topic: the
 * shared push helper filters devices by `tenant_id`.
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

  const parsed = SendPushInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse('Validation failed', 400, parsed.error.flatten().fieldErrors);
  }

  const admin = createAdminClient();
  const { data: me, error: meError } = await admin.rpc('get_platform_staff_me', {
    p_profile_id: user.id,
  });

  if (meError) {
    log.error('send-push: platform lookup failed', meError);
    return errorResponse('Failed to check permissions', 500);
  }

  const staff = Array.isArray(me) ? me[0] : me;
  const permissions: string[] = Array.isArray(staff?.permissions) ? staff.permissions : [];
  if (!permissions.includes('ONBOARD_TENANT') && !permissions.includes('MANAGE_PLATFORM_STAFF')) {
    return errorResponse('Forbidden: missing platform app permission', 403);
  }

  const { data: tenant, error: tenantError } = await admin
    .from('tenants')
    .select('id,status')
    .eq('id', parsed.data.tenantId)
    .maybeSingle();

  if (tenantError) {
    log.error('send-push: tenant lookup failed', tenantError);
    return errorResponse('Failed to load club', 500);
  }
  if (!tenant || tenant.status !== 'ACTIVE') {
    return errorResponse('Club not found', 404);
  }

  const result = await sendPushMessage({
    tenantId: tenant.id,
    kind: 'BROADCAST',
    audience: parsed.data.audience,
    copy: {
      titleEn: parsed.data.titleEn,
      titleTh: parsed.data.titleTh,
      bodyEn: parsed.data.bodyEn,
      bodyTh: parsed.data.bodyTh,
    },
    data: { type: 'broadcast', tenantId: tenant.id, ...(parsed.data.data ?? {}) },
    createdBy: user.id,
  });

  return jsonResponse({
    sent: result.sent,
    failed: result.failed,
    skipped: result.skipped,
  });
});
