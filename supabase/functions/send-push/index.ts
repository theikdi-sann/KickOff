import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { SendPushInputSchema } from '../_shared/dto/push.ts';
import { log } from '../_shared/log.ts';
import { sendPushMessage } from '../_shared/push.ts';
import { createAdminClient, createUserClient, getAuthenticatedUser } from '../_shared/supabase.ts';

/**
 * Club-only broadcast. The caller must hold SEND_PUSH for the target club;
 * platform staff have no broadcast capability. The shared push helper filters
 * devices by `tenant_id`, so one club can never notify another.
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
  const userClient = createUserClient(req.headers.get('Authorization'));
  if (!userClient) {
    return errorResponse('Unauthorized', 401);
  }

  const { data: capabilities, error: capabilityError } = await userClient.rpc(
    'get_my_tenant_capabilities',
    { p_tenant_id: parsed.data.tenantId },
  );

  if (capabilityError) {
    log.error('send-push: capability lookup failed', capabilityError);
    return errorResponse('Failed to check permissions', 500);
  }

  if (!Array.isArray(capabilities) || !capabilities.includes('SEND_PUSH')) {
    return errorResponse('Forbidden: missing SEND_PUSH capability', 403);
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
