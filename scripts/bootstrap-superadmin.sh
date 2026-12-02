#!/usr/bin/env bash
set -euo pipefail

# command-line usage:
# eval "$(npx supabase status -o env)"
# SUPABASE_URL="$API_URL" \
# DATABASE_URL="$DB_URL" \
# SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" \
# SUPERADMIN_EMAIL="enter-your-email" \
# SUPERADMIN_PASSWORD="enter-your-password" \
# ./scripts/bootstrap-superadmin.sh

# Defaults for local Supabase CLI (`supabase start`)
SUPABASE_URL="${SUPABASE_URL:-http://127.0.0.1:54321}"
DATABASE_URL="${DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
SUPERADMIN_FULL_NAME="${SUPERADMIN_FULL_NAME:-Platform Super Admin}"

# Required environment variables
: "${SUPABASE_SERVICE_ROLE_KEY:?Set SUPABASE_SERVICE_ROLE_KEY (from 'supabase status')}"
: "${SUPERADMIN_EMAIL:?Set SUPERADMIN_EMAIL}"
: "${SUPERADMIN_PASSWORD:?Set SUPERADMIN_PASSWORD}"

command -v curl >/dev/null 2>&1 || { echo "Error: curl is required"; exit 1; }
command -v jq   >/dev/null 2>&1 || { echo "Error: jq is required"; exit 1; }
command -v psql >/dev/null 2>&1 || { echo "Error: psql is required"; exit 1; }

echo "-> Bootstrapping SUPER_ADMIN for ${SUPERADMIN_EMAIL}..."

# 1. Create the auth user via Admin API (email pre-confirmed)
RESPONSE=$(curl -sS -w "\n%{http_code}" -X POST "${SUPABASE_URL}/auth/v1/admin/users" \
  -H "apikey: ${SUPABASE_SERVICE_ROLE_KEY}" \
  -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
  -H "Content-Type: application/json" \
  -d "$(jq -n \
    --arg email "$SUPERADMIN_EMAIL" \
    --arg password "$SUPERADMIN_PASSWORD" \
    --arg full_name "$SUPERADMIN_FULL_NAME" \
    '{email: $email, password: $password, email_confirm: true, user_metadata: {full_name: $full_name}}')")

HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
BODY=$(echo "$RESPONSE" | sed '$d')

if [[ "$HTTP_CODE" -eq 200 || "$HTTP_CODE" -eq 201 ]]; then
  USER_ID=$(echo "$BODY" | jq -r '.id')
  echo "-> Created auth user: ${USER_ID}"
else
  # If user already exists, look up their UUID directly
  USER_ID=$(psql "$DATABASE_URL" -t -A -v email="$SUPERADMIN_EMAIL" \
    -c "SELECT id FROM auth.users WHERE lower(email) = lower(:'email') LIMIT 1;")

  if [[ -z "$USER_ID" ]]; then
    echo "Error creating user (HTTP ${HTTP_CODE}): ${BODY}"
    exit 1
  fi
  echo "-> Auth user already exists: ${USER_ID}"
fi

# 2. Ensure profile exists (trigger handles new users) and promote to SUPER_ADMIN
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
  -v user_id="$USER_ID" \
  -v email="$SUPERADMIN_EMAIL" \
  -v full_name="$SUPERADMIN_FULL_NAME" <<'SQL'
INSERT INTO public.profiles (id, email, full_name)
VALUES (:'user_id'::uuid, lower(:'email'), :'full_name')
ON CONFLICT (id) DO NOTHING;

INSERT INTO platform.staff (profile_id, role, status)
VALUES (:'user_id'::uuid, 'SUPER_ADMIN', 'ACTIVE')
ON CONFLICT (profile_id) DO UPDATE
SET role = 'SUPER_ADMIN',
    status = 'ACTIVE',
    updated_at = now();
SQL

echo "-> Done. ${SUPERADMIN_EMAIL} is now an ACTIVE SUPER_ADMIN."