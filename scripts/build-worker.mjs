#!/usr/bin/env node
/**
 * KickOff APK build worker.
 *
 * Runs on the operator's machine or a small VPS. It polls the hosted
 * `app_builds` table for QUEUED rows, generates the club's EAS profile from
 * `tenant_apps`, runs a cloud EAS build, uploads the APK to the `apks` bucket,
 * and records the result.
 *
 * The worker only needs outbound network access, so it works behind NAT.
 *
 * Required environment (or supabase/.env):
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *
 * Shared mobile build environment (or apps/mobile/.env):
 *   EXPO_PUBLIC_SUPABASE_URL
 *   EXPO_PUBLIC_SUPABASE_ANON_KEY
 *   EXPO_PUBLIC_FUNCTIONS_URL
 *   EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY
 *   EAS_PROJECT_ID
 *
 * Optional:
 *   WORKER_POLL_MS        polling interval, default 15000
 *   EAS_CLI               EAS command, default "npx eas-cli@latest"
 *   WORKER_ONCE           set to 1 to drain the queue and exit
 */

import { spawn } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOBILE_DIR = path.join(ROOT, 'apps', 'mobile');
const ASSETS_ROOT = path.join(MOBILE_DIR, '.build-assets');
const EAS_JSON = path.join(MOBILE_DIR, 'eas.json');
const POLL_MS = Number(process.env.WORKER_POLL_MS ?? 15_000);
const EAS_CLI = process.env.EAS_CLI ?? 'npx --yes eas-cli@latest';

function parseEnvFile(text) {
  const out = {};
  for (const line of text.split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) out[match[1]] = match[2];
  }
  return out;
}

async function readEnvIfExists(file) {
  try {
    return parseEnvFile(await readFile(file, 'utf8'));
  } catch {
    return {};
  }
}

const supabaseEnv = {
  ...(await readEnvIfExists(path.join(ROOT, 'supabase', '.env'))),
  ...process.env,
};
const mobileEnv = {
  ...(await readEnvIfExists(path.join(MOBILE_DIR, '.env'))),
  ...process.env,
};

const SUPABASE_URL = supabaseEnv.SUPABASE_URL;
const SERVICE_KEY = supabaseEnv.SUPABASE_SERVICE_ROLE_KEY;
const SHARED_BUILD_ENV = {
  EAS_PROJECT_ID: mobileEnv.EAS_PROJECT_ID,
  EXPO_PUBLIC_SUPABASE_URL: mobileEnv.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: mobileEnv.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  EXPO_PUBLIC_FUNCTIONS_URL:
    mobileEnv.EXPO_PUBLIC_FUNCTIONS_URL ??
    (mobileEnv.EXPO_PUBLIC_SUPABASE_URL
      ? `${mobileEnv.EXPO_PUBLIC_SUPABASE_URL}/functions/v1`
      : undefined),
  EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY: mobileEnv.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY,
};

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}
for (const [key, value] of Object.entries(SHARED_BUILD_ENV)) {
  if (!value) {
    console.error(`Missing shared mobile build value: ${key}`);
    process.exit(1);
  }
}

if (
  process.env.WORKER_ALLOW_HTTP !== '1' &&
  !String(SHARED_BUILD_ENV.EXPO_PUBLIC_SUPABASE_URL).startsWith('https://')
) {
  console.error(
    'Refusing to build: EXPO_PUBLIC_SUPABASE_URL must be HTTPS for a shipped APK. ' +
      'Set it in apps/mobile/.env or the worker environment, or set WORKER_ALLOW_HTTP=1 for a throwaway test.',
  );
  process.exit(1);
}

const headers = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json',
};

async function rest(pathname, init = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathname}`, {
    ...init,
    headers: { ...headers, ...init.headers },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${pathname} ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

async function uploadApk(tenantId, buildId, filePath) {
  const body = await readFile(filePath);
  const objectPath = `${tenantId}/${buildId}.apk`;
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/apks/${objectPath}`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/vnd.android.package-archive',
      'x-upsert': 'true',
    },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 400 || res.status === 413) {
      console.warn(`[build] storage rejected the APK (${res.status}); keeping the EAS URL`);
      return null;
    }
    throw new Error(`APK upload ${res.status}: ${text}`);
  }
  return `${SUPABASE_URL}/storage/v1/object/public/apks/${objectPath}`;
}

function jsonCandidates(stdout) {
  const candidates = [];
  for (const line of stdout.split('\n')) {
    const text = line.trim();
    if (!text.startsWith('{') && !text.startsWith('[')) continue;
    try {
      candidates.push(JSON.parse(text));
    } catch {
      // Not a JSON line; progress output is ignored.
    }
  }
  try {
    candidates.push(JSON.parse(stdout));
  } catch {
    // Whole output is not JSON.
  }
  return candidates;
}

function buildFrom(parsed) {
  if (Array.isArray(parsed)) return parsed.find((item) => item && typeof item.id === 'string');
  if (parsed && typeof parsed === 'object' && typeof parsed.id === 'string') return parsed;
  if (parsed && typeof parsed === 'object' && typeof parsed.buildId === 'string') return parsed;
  return null;
}

function artifactFrom(build) {
  return build?.artifacts?.buildUrl ?? build?.artifacts?.applicationArchiveUrl ?? null;
}

async function fetchBuildArtifact(buildId) {
  const { stdout } = await run(
    'sh',
    ['-c', `${EAS_CLI} build:view ${JSON.stringify(buildId)} --json`],
    { cwd: MOBILE_DIR },
  );
  for (const candidate of jsonCandidates(stdout)) {
    const build = buildFrom(candidate);
    const url = artifactFrom(build);
    if (url) return url;
  }
  return null;
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? ROOT,
      env: { ...process.env, ...options.env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      process.stdout.write(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
      process.stderr.write(chunk);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${command} exited ${code}\n${stderr.slice(-2000)}`));
    });
  });
}

async function download(url, target) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`asset download ${res.status}: ${url}`);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, Buffer.from(await res.arrayBuffer()));
}

async function buildClub(tenantId) {
  const [tenant] = await rest(`tenants?select=id,name,slug&id=eq.${tenantId}`);
  const [app] = await rest(`tenant_apps?select=*&tenant_id=eq.${tenantId}`);
  if (!tenant || !app) throw new Error('Tenant or app config not found');
  if (!app.is_enabled) throw new Error('App is disabled');

  const assetDir = path.join(ASSETS_ROOT, tenant.slug);
  await rm(assetDir, { recursive: true, force: true });
  await mkdir(assetDir, { recursive: true });

  const assets = {};
  if (app.icon_url) {
    assets.APP_ICON = `./.build-assets/${tenant.slug}/icon.png`;
    await download(app.icon_url, path.join(assetDir, 'icon.png'));
  }
  if (app.splash_url) {
    assets.APP_SPLASH = `./.build-assets/${tenant.slug}/splash-icon.png`;
    await download(app.splash_url, path.join(assetDir, 'splash-icon.png'));
  }
  if (app.adaptive_icon_url) {
    assets.APP_ADAPTIVE_FOREGROUND = `./.build-assets/${tenant.slug}/adaptive-icon.png`;
    await download(app.adaptive_icon_url, path.join(assetDir, 'adaptive-icon.png'));
  }
  if (app.firebase_config_url) {
    assets.GOOGLE_SERVICES_FILE = `./.build-assets/${tenant.slug}/google-services.json`;
    await download(app.firebase_config_url, path.join(assetDir, 'google-services.json'));
  }

  const profileName = app.eas_profile || `club-${tenant.slug}`;
  const originalEas = await readFile(EAS_JSON, 'utf8');
  const eas = JSON.parse(originalEas);
  eas.build ??= {};
  eas.build[profileName] = {
    distribution: 'internal',
    android: { buildType: 'apk' },
    env: {
      ...SHARED_BUILD_ENV,
      APP_NAME: app.app_name,
      APP_SCHEME: app.scheme,
      ANDROID_PACKAGE: app.package_name,
      APP_SPLASH_BACKGROUND: app.splash_background,
      APP_ADAPTIVE_BACKGROUND: app.adaptive_background,
      APP_PRIMARY_COLOR: app.primary_color,
      EXPO_PUBLIC_CLUB_SLUG: tenant.slug,
      ...assets,
    },
  };

  try {
    await writeFile(EAS_JSON, `${JSON.stringify(eas, null, 2)}\n`);

    console.log(`[build] eas profile ${profileName} for ${tenant.slug}`);
    const { stdout } = await run(
      'sh',
      [
        '-c',
        `${EAS_CLI} build --profile ${JSON.stringify(profileName)} --platform android --non-interactive --json`,
      ],
      { cwd: MOBILE_DIR },
    );

    const build = jsonCandidates(stdout).map(buildFrom).find(Boolean);
    if (!build) throw new Error('Could not parse EAS build JSON output');

    if (build.status && build.status !== 'FINISHED') {
      throw new Error(`EAS build ended with status ${build.status}`);
    }

    const easBuildId = build.id ?? build.buildId;
    if (!easBuildId) throw new Error('EAS build did not return a build id');

    let artifactUrl = artifactFrom(build);
    if (!artifactUrl) {
      console.log(`[build] artifact missing from build output, fetching ${easBuildId}`);
      artifactUrl = await fetchBuildArtifact(String(easBuildId));
    }
    if (!artifactUrl) throw new Error('EAS build did not return an APK');

    console.log(`[build] artifact ready: ${artifactUrl}`);

    // The hosted Storage upload limit is often below an Android APK's size.
    // Try to mirror small builds into the bucket; keep the EAS URL otherwise.
    const maxUpload = Number(process.env.APK_UPLOAD_MAX_BYTES ?? 45 * 1024 * 1024);
    let artifactBytes = null;
    try {
      const head = await fetch(artifactUrl, { method: 'HEAD', redirect: 'follow' });
      artifactBytes = Number(head.headers.get('content-length')) || null;
    } catch {
      // Size is optional; try the upload when unknown.
    }

    let apkUrl = artifactUrl;
    if (artifactBytes === null || artifactBytes <= maxUpload) {
      console.log(`[build] downloading APK ${artifactUrl}`);
      const apkPath = path.join(assetDir, `${easBuildId}.apk`);
      await download(artifactUrl, apkPath);
      apkUrl = (await uploadApk(tenantId, easBuildId, apkPath)) ?? artifactUrl;
      await rm(apkPath, { force: true });
    } else {
      console.log(
        `[build] APK is ${Math.round(artifactBytes / 1048576)} MB, above the ${Math.round(
          maxUpload / 1048576,
        )} MB storage limit; keeping the EAS URL`,
      );
    }

    return { easBuildId, apkUrl, version: app.version };
  } finally {
    await writeFile(EAS_JSON, originalEas);
    await rm(assetDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function claimNextBuild() {
  const rows = await rest(
    'app_builds?select=id,tenant_id,app_id&status=eq.QUEUED&order=created_at.asc&limit=1',
  );
  const candidate = rows?.[0];
  if (!candidate) return null;

  const claimed = await rest(`app_builds?id=eq.${candidate.id}&status=eq.QUEUED`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ status: 'RUNNING', started_at: new Date().toISOString() }),
  });
  return claimed?.[0] ?? null;
}

async function processOnce() {
  const build = await claimNextBuild();
  if (!build) return false;

  console.log(`[build] starting ${build.id} for tenant ${build.tenant_id}`);
  try {
    const result = await buildClub(build.tenant_id);
    await rest(`app_builds?id=eq.${build.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'SUCCEEDED',
        eas_build_id: result.easBuildId,
        apk_url: result.apkUrl,
        version: result.version,
        finished_at: new Date().toISOString(),
        error_message: null,
      }),
    });
    console.log(`[build] succeeded ${build.id}: ${result.apkUrl}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[build] failed ${build.id}: ${message}`);
    await rest(`app_builds?id=eq.${build.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'FAILED',
        error_message: message.slice(0, 4000),
        finished_at: new Date().toISOString(),
      }),
    });
  }
  return true;
}

async function main() {
  console.log(`[worker] polling ${SUPABASE_URL} every ${POLL_MS}ms`);
  for (;;) {
    let didWork = false;
    try {
      didWork = await processOnce();
    } catch (err) {
      console.error('[worker] poll failed:', err instanceof Error ? err.message : err);
    }
    if (process.env.WORKER_ONCE === '1' && !didWork) return;
    if (!didWork) await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

await main();
