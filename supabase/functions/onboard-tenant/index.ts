import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, getAuthenticatedUser } from '../_shared/supabase.ts';
import { OnboardTenantInputSchema } from '../_shared/dto/onboard-tenant.ts';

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

  const admin = createAdminClient();

  // 2. Verify active platform staff + ONBOARD_TENANT permission
  const { data: staffRows, error: staffError } = await admin.rpc('get_platform_staff_me', {
    p_profile_id: user.id,
  });

  if (staffError) {
    console.error('get_platform_staff_me error:', staffError);
    return errorResponse('Internal server error', 500);
  }

  const staff = Array.isArray(staffRows) ? staffRows[0] : staffRows;
  if (!staff || !staff.permissions?.includes('ONBOARD_TENANT')) {
    return errorResponse('Forbidden: missing ONBOARD_TENANT permission', 403);
  }

  // 3. Parse & validate request body
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return errorResponse('Invalid JSON body', 400);
  }

  const parsed = OnboardTenantInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse('Validation failed', 400, parsed.error.flatten().fieldErrors);
  }

  const input = parsed.data;

  // 4. Find an existing profile, or create the owner and generate a setup link.
  // `generateLink` creates the user without sending an email, so onboarding is
  // not blocked by the mailer rate limit. The platform admin shares the link.
  let ownerProfileId: string;
  let invitedNewUser = false;
  let ownerSetupLink: string | null = null;

  const { data: existingProfile, error: profileLookupError } = await admin
    .from('profiles')
    .select('id')
    .ilike('email', input.ownerEmail)
    .maybeSingle();

  if (profileLookupError) {
    console.error('Profile lookup error:', profileLookupError);
    return errorResponse('Internal server error', 500);
  }

  if (existingProfile) {
    ownerProfileId = existingProfile.id;
  } else {
    const { data: invited, error: inviteError } = await admin.auth.admin.generateLink({
      type: 'invite',
      email: input.ownerEmail,
      options: {
        data: {
          full_name: input.ownerFullName,
          phone: input.ownerPhone,
        },
        redirectTo: `${Deno.env.get('ADMIN_APP_URL') ?? 'http://localhost:3000'}/auth/set-password`,
      },
    });

    if (inviteError || !invited.user) {
      console.error('generateLink invite error:', inviteError);
      return errorResponse(inviteError?.message ?? 'Failed to prepare owner account', 400);
    }

    ownerProfileId = invited.user.id;
    ownerSetupLink = invited.properties.action_link;
    invitedNewUser = true;
  }

  // 5. Create tenant, CLUB_OWNER role, capabilities, staff record, and audit log atomically
  const { data: onboardRows, error: onboardError } = await admin.rpc('onboard_tenant_atomic', {
    p_platform_staff_id: staff.staff_id,
    p_name: input.name,
    p_slug: input.slug,
    p_currency: input.currency,
    p_locale: input.locale,
    p_timezone: input.timezone,
    p_owner_profile_id: ownerProfileId,
    p_owner_full_name: input.ownerFullName,
    p_owner_phone: input.ownerPhone,
    p_contact_email: input.contactEmail ?? null,
    p_application_fee_bps: input.applicationFeeBps,
  });

  if (onboardError) {
    if (onboardError.code === '23505') {
      return errorResponse(`Tenant slug "${input.slug}" already exists`, 409);
    }
    console.error('onboard_tenant_atomic error:', onboardError);
    return errorResponse('Failed to onboard tenant', 500);
  }

  const result = Array.isArray(onboardRows) ? onboardRows[0] : onboardRows;

  return jsonResponse(
    {
      tenantId: result.tenant_id,
      slug: input.slug,
      ownerProfileId,
      ownerStaffId: result.owner_staff_id,
      ownerRoleId: result.owner_role_id,
      invitedNewUser,
      ownerSetupLink,
    },
    201,
  );
});