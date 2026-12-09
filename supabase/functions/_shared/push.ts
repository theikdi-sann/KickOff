import { log } from './log.ts';
import { createAdminClient } from './supabase.ts';

export type PushAudience = 'FAN' | 'STAFF' | 'ALL';
export type PushKind = 'ORDER_PAID' | 'REFUND' | 'MATCH_REMINDER' | 'BROADCAST';

export interface PushCopy {
  titleEn: string;
  titleTh: string;
  bodyEn: string;
  bodyTh: string;
}

export interface SendPushInput {
  tenantId: string;
  kind: PushKind;
  copy: PushCopy;
  audience?: PushAudience;
  profileId?: string | null;
  dedupeKey?: string | null;
  data?: Record<string, unknown>;
  createdBy?: string | null;
}

interface DeviceRow {
  expo_push_token: string;
  locale: string;
}

interface ExpoTicket {
  status?: string;
  details?: { error?: string };
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const BATCH_SIZE = 100;

function validToken(token: string) {
  return /^(Exponent|Expo)PushToken\[[^\]]+\]$/.test(token);
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function targetProfileIds(
  admin: ReturnType<typeof createAdminClient>,
  tenantId: string,
  audience: PushAudience,
): Promise<string[] | null> {
  if (audience === 'ALL') return null;

  const table = audience === 'FAN' ? 'fans' : 'staff';
  const statusColumn = audience === 'FAN' ? 'status' : 'employment_status';
  const statusValue = 'ACTIVE';

  const { data, error } = await admin
    .from(table)
    .select('profile_id')
    .eq('tenant_id', tenantId)
    .eq(statusColumn, statusValue);

  if (error) {
    log.error('push: audience lookup failed', error);
    return [];
  }

  return (data ?? [])
    .map((row) => String((row as { profile_id: string }).profile_id))
    .filter(Boolean);
}

async function deactivateTokens(
  admin: ReturnType<typeof createAdminClient>,
  tenantId: string,
  tokens: string[],
) {
  if (tokens.length === 0) return;
  const { error } = await admin
    .from('devices')
    .update({ is_active: false })
    .eq('tenant_id', tenantId)
    .in('expo_push_token', tokens);

  if (error) log.warn('push: could not deactivate invalid tokens', error);
}

/** Sends one stored message and records the result. */
export async function deliverPushMessage(messageId: string) {
  const admin = createAdminClient();
  const { data: message, error: messageError } = await admin
    .from('push_messages')
    .select('*')
    .eq('id', messageId)
    .maybeSingle();

  if (messageError) {
    log.error('push: message lookup failed', messageError);
    return { sent: 0, failed: 0 };
  }
  if (!message || message.status !== 'QUEUED') return { sent: 0, failed: 0 };

  try {
    const profileIds = message.profile_id
      ? [String(message.profile_id)]
      : await targetProfileIds(admin, String(message.tenant_id), message.audience);

    let devicesQuery = admin
      .from('devices')
      .select('expo_push_token,locale')
      .eq('tenant_id', message.tenant_id)
      .eq('is_active', true);

    if (profileIds !== null) {
      if (profileIds.length === 0) {
        await admin
          .from('push_messages')
          .update({ status: 'SENT', sent_count: 0, failed_count: 0, sent_at: new Date().toISOString() })
          .eq('id', messageId);
        return { sent: 0, failed: 0 };
      }
      devicesQuery = devicesQuery.in('profile_id', profileIds);
    }

    const { data: devices, error: deviceError } = await devicesQuery;
    if (deviceError) throw new Error(deviceError.message);

    const valid = (devices ?? []).filter((device) =>
      validToken(String((device as DeviceRow).expo_push_token)),
    ) as DeviceRow[];

    if (valid.length === 0) {
      await admin
        .from('push_messages')
        .update({ status: 'SENT', sent_count: 0, failed_count: 0, sent_at: new Date().toISOString() })
        .eq('id', messageId);
      return { sent: 0, failed: 0 };
    }

    let sent = 0;
    let failed = 0;
    const invalidTokens: string[] = [];

    for (const batch of chunk(valid, BATCH_SIZE)) {
      const payload = batch.map((device) => {
        const thai = String(device.locale) === 'th';
        return {
          to: device.expo_push_token,
          title: thai ? message.title_th : message.title_en,
          body: thai ? message.body_th : message.body_en,
          data: message.data ?? {},
          sound: 'default',
          priority: 'high',
          channelId: 'default',
        };
      });

      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'Accept-Encoding': 'gzip, deflate',
        },
        body: JSON.stringify(payload),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(`Expo push ${res.status}: ${JSON.stringify(body).slice(0, 500)}`);
      }

      const tickets: ExpoTicket[] = Array.isArray(body?.data) ? body.data : [];
      tickets.forEach((ticket, index) => {
        if (ticket.status === 'error') {
          failed += 1;
          if (ticket.details?.error === 'DeviceNotRegistered') {
            const token = batch[index]?.expo_push_token;
            if (token) invalidTokens.push(token);
          }
        } else {
          sent += 1;
        }
      });
    }

    await deactivateTokens(admin, String(message.tenant_id), invalidTokens);

    await admin
      .from('push_messages')
      .update({
        status: sent > 0 ? 'SENT' : 'FAILED',
        sent_count: sent,
        failed_count: failed,
        error: sent === 0 && failed > 0 ? 'All push tickets failed' : null,
        sent_at: new Date().toISOString(),
      })
      .eq('id', messageId);

    return { sent, failed };
  } catch (err) {
    const messageText = err instanceof Error ? err.message : String(err);
    log.error('push: delivery failed', messageText);
    await admin
      .from('push_messages')
      .update({ status: 'FAILED', error: messageText.slice(0, 2000) })
      .eq('id', messageId);
    return { sent: 0, failed: 0 };
  }
}

/** Stores then delivers a push. Duplicate dedupe keys are skipped. */
export async function sendPushMessage(input: SendPushInput) {
  const admin = createAdminClient();
  const row = {
    tenant_id: input.tenantId,
    kind: input.kind,
    audience: input.audience ?? 'FAN',
    profile_id: input.profileId ?? null,
    dedupe_key: input.dedupeKey ?? null,
    title_en: input.copy.titleEn,
    title_th: input.copy.titleTh,
    body_en: input.copy.bodyEn,
    body_th: input.copy.bodyTh,
    data: input.data ?? {},
    created_by: input.createdBy ?? null,
  };

  if (input.dedupeKey) {
    const { data, error } = await admin
      .from('push_messages')
      .upsert(row, { onConflict: 'tenant_id,dedupe_key', ignoreDuplicates: true })
      .select('id');

    if (error) {
      log.error('push: could not store message', error);
      return { skipped: true, sent: 0, failed: 0 };
    }
    if (!data || data.length === 0) return { skipped: true, sent: 0, failed: 0 };
    const result = await deliverPushMessage(String(data[0]?.id));
    return { skipped: false, ...result };
  }

  const { data, error } = await admin.from('push_messages').insert(row).select('id');
  if (error || !data?.[0]) {
    log.error('push: could not store message', error);
    return { skipped: true, sent: 0, failed: 0 };
  }
  const result = await deliverPushMessage(String(data[0].id));
  return { skipped: false, ...result };
}

/** Drains queued scheduled messages. Called by the push-dispatch function. */
export async function drainPushQueue(limit = 20) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('push_messages')
    .select('id')
    .eq('status', 'QUEUED')
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) {
    log.error('push: queue lookup failed', error);
    return 0;
  }

  const ids = (data ?? []).map((row) => String((row as { id: string }).id));
  for (const id of ids) await deliverPushMessage(id);
  return ids.length;
}

function orderCopy(event: 'paid' | 'refund', orderNumber: string): PushCopy {
  if (event === 'paid') {
    return {
      titleEn: 'Tickets ready',
      titleTh: 'ตั๋วพร้อมแล้ว',
      bodyEn: `Order ${orderNumber} is paid. Show your QR at the gate.`,
      bodyTh: `คำสั่งซื้อ ${orderNumber} ชำระแล้ว แสดง QR ที่ประตู`,
    };
  }
  return {
    titleEn: 'Refund processed',
    titleTh: 'คืนเงินสำเร็จ',
    bodyEn: `Your refund for ${orderNumber} has been processed.`,
    bodyTh: `การคืนเงินสำหรับ ${orderNumber} ดำเนินการแล้ว`,
  };
}

/** Notifies the buyer of an order event. Safe to call from retries. */
export async function notifyOrderEvent(params: {
  tenantId: string;
  orderId: string;
  event: 'paid' | 'refund';
  refundId?: string;
}) {
  const admin = createAdminClient();
  const { data: order, error } = await admin
    .from('orders')
    .select('id,order_number,fan_id')
    .eq('tenant_id', params.tenantId)
    .eq('id', params.orderId)
    .maybeSingle();

  if (error || !order) {
    log.warn('push: order lookup for notification failed', { orderId: params.orderId, error });
    return;
  }

  const { data: fan } = await admin
    .from('fans')
    .select('profile_id')
    .eq('tenant_id', params.tenantId)
    .eq('id', order.fan_id)
    .maybeSingle();

  if (!fan?.profile_id) return;

  const dedupeKey =
    params.event === 'paid'
      ? `order:${params.orderId}:paid`
      : `refund:${params.refundId ?? params.orderId}:succeeded`;

  await sendPushMessage({
    tenantId: params.tenantId,
    kind: params.event === 'paid' ? 'ORDER_PAID' : 'REFUND',
    profileId: String(fan.profile_id),
    dedupeKey,
    copy: orderCopy(params.event, String(order.order_number)),
    data: {
      type: params.event === 'paid' ? 'order_paid' : 'refund',
      orderId: params.orderId,
      tenantId: params.tenantId,
    },
  });
}
