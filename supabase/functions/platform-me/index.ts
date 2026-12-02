import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, getAuthenticatedUser } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('Unauthorized', 401);
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('get_platform_staff_me', {
    p_profile_id: user.id,
  });

  if (error) {
    console.error('get_platform_staff_me error:', error);
    return errorResponse('Internal server error', 500);
  }

  const staff = Array.isArray(data) ? data[0] : data;
  if (!staff) {
    return errorResponse('Forbidden: not active platform staff', 403);
  }

  return jsonResponse({
    staffId: staff.staff_id,
    profileId: staff.profile_id,
    email: staff.email,
    fullName: staff.full_name,
    role: staff.role,
    permissions: staff.permissions,
  });
});