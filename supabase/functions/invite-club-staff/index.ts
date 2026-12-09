import { InviteClubStaffInputSchema } from '../_shared/dto/invite-club-staff.ts';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import {createUserClient, createAdminClient, getAuthenticatedUser} from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  // 1. Authenticate caller
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('Unauthorized', 401);
  }

  // 2. Parse & validate request body
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return errorResponse('Invalid JSON body', 400);
  }

  const parsed = InviteClubStaffInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse('Validation failed', 400, parsed.error.flatten().fieldErrors);
  }

  const input = parsed.data;
  const authHeader = req.headers.get('Authorization')!;

  // 3. Verify caller has MANAGE_STAFF capability in this tenant
  const userClient = createUserClient(authHeader);
  if (!userClient) {
    return errorResponse('Unauthorized', 401);
  }

  const { data: capabilities, error: capError } = await userClient.rpc(
    'get_my_tenant_capabilities',
    { p_tenant_id: input.tenantId },
  );

  if (capError) {
    console.error('get_my_tenant_capabilities error:', capError);
    return errorResponse('Internal server error', 500);
  }

  if (!Array.isArray(capabilities) || !capabilities.includes('MANAGE_STAFF')) {
    return errorResponse('Forbidden: missing MANAGE_STAFF capability', 403);
  }

  const admin = createAdminClient();

  // 4. Fetch caller's staff.id for granted_by audit trail
  const { data: callerStaff, error: callerStaffError } = await admin
    .from('staff')
    .select('id')
    .eq('tenant_id', input.tenantId)
    .eq('profile_id', user.id)
    .eq('employment_status', 'ACTIVE')
    .maybeSingle();

  if (callerStaffError || !callerStaff) {
    console.error('Caller staff lookup error:', callerStaffError);
    return errorResponse('Forbidden: caller is not active staff for this tenant', 403);
  }

  // 5. Find an existing profile, or create the user and return a setup link.
  // The link is generated without sending email, so mailer rate limits cannot
  // block staff invitations.
  let targetProfileId: string;
  let invitedNewUser = false;
  let setupLink: string | null = null;

  const { data: existingProfile, error: profileLookupError } = await admin
    .from('profiles')
    .select('id')
    .ilike('email', input.email)
    .maybeSingle();

  if (profileLookupError) {
    console.error('Profile lookup error:', profileLookupError);
    return errorResponse('Internal server error', 500);
  }

  if (existingProfile) {
    targetProfileId = existingProfile.id;
  } else {
    const { data: invited, error: inviteError } = await admin.auth.admin.generateLink({
      type: 'invite',
      email: input.email,
      options: {
        data: {
          full_name: input.fullName,
          phone: input.phone,
        },
        redirectTo: `${Deno.env.get('ADMIN_APP_URL') ?? 'http://localhost:3000'}/auth/set-password`,
      },
    });

    if (inviteError || !invited.user) {
      console.error('generateLink invite error:', inviteError);
      return errorResponse(inviteError?.message ?? 'Failed to prepare the staff account', 400);
    }

    targetProfileId = invited.user.id;
    setupLink = invited.properties.action_link;
    invitedNewUser = true;
  }

  // 6. Create staff record and assign roles atomically
  const { data: staffId, error: addStaffError } = await admin.rpc('add_club_staff_atomic', {
    p_tenant_id: input.tenantId,
    p_profile_id: targetProfileId,
    p_full_name: input.fullName,
    p_phone: input.phone,
    p_role_ids: input.roleIds,
    p_granted_by_staff_id: callerStaff.id,
  });

  if (addStaffError) {
    if (addStaffError.code === '23505') {
      return errorResponse('User is already a staff member for this club', 409);
    }
    if (addStaffError.code === '23503') {
      return errorResponse('One or more roleIds are invalid for this club', 400);
    }
    console.error('add_club_staff_atomic error:', addStaffError);
    return errorResponse('Failed to add club staff', 500);
  }

  return jsonResponse(
    {
      staffId,
      profileId: targetProfileId,
      invitedNewUser,
      setupLink,
    },
    201,
  );
});