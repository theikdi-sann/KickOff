import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Database } from '@kickoff/shared';
import { supabase } from '@/lib/supabase';

type Functions = Database['public']['Functions'];
type OrderStatus = Database['public']['Enums']['order_status'];
type TicketStatus = Database['public']['Enums']['ticket_status'];

export type MatchCatalogRow = Functions['fan_match_catalog']['Returns'][number];
export type CreateOrderResult = Functions['create_order']['Returns'][number];

export type SeatStatus = 'AVAILABLE' | 'HELD' | 'SOLD';

export interface MatchSalesMatch {
  id: string;
  venueId: string;
  venueName: string;
  venueCity: string;
  opponent: string;
  opponentShort: string;
  opponentLogoUrl: string | null;
  competition: string;
  season: string;
  kickOffAt: string;
  gatesOpenAt: string | null;
  salesOpenAt: string;
  salesCloseAt: string;
  status: string;
  isOnSale: boolean;
  salesState: 'UPCOMING' | 'OPEN' | 'CLOSED';
}

export interface MatchSalesZone {
  id: string;
  name: string;
  code: string;
  zoneType: string;
  price: number;
  capacity: number;
  seatsTotal: number;
  seatsAvailable: number;
}

export interface MatchSalesSeat {
  id: string;
  zoneId: string;
  rowLabel: string;
  seatNumber: number;
  seatLabel: string;
  seatType: string;
  price: number;
  status: SeatStatus;
  isMine: boolean;
  holdExpiresAt: string | null;
}

export interface MatchSales {
  serverTime: string;
  currency: string;
  match: MatchSalesMatch;
  zones: MatchSalesZone[];
  seats: MatchSalesSeat[];
}

export interface MyOrderTicket {
  id: string;
  status: TicketStatus;
  price: number;
  seatLabel: string | null;
  rowLabel: string | null;
  seatNumber: number | null;
}

export interface MyOrder {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  currency: string;
  subtotal: number;
  total: number;
  expiresAt: string;
  paidAt: string | null;
  stripePaymentIntentId: string | null;
  tickets: MyOrderTicket[];
}

/** RFC 4122 v4 id, used as the `create_order` idempotency key. */
export function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

/** Published home fixtures with priced, seat-backed zones. */
export function useMatchCatalog(tenantId: string | undefined) {
  return useQuery({
    queryKey: ['match-catalog', tenantId],
    enabled: Boolean(tenantId),
    staleTime: 15_000,
    refetchInterval: 30_000,
    queryFn: async (): Promise<MatchCatalogRow[]> => {
      const { data, error } = await supabase.rpc('fan_match_catalog', {
        p_tenant_id: tenantId as string,
      });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}

/** One consistent match + zone + seat snapshot. `fan_match_sales` returns jsonb. */
export function useMatchSales(tenantId: string | undefined, matchId: string | undefined) {
  return useQuery({
    queryKey: ['match-sales', tenantId, matchId],
    enabled: Boolean(tenantId && matchId),
    staleTime: 5_000,
    refetchInterval: 12_000,
    queryFn: async (): Promise<MatchSales> => {
      const { data, error } = await supabase.rpc('fan_match_sales', {
        p_tenant_id: tenantId as string,
        p_match_id: matchId as string,
      });
      if (error) throw new Error(error.message);
      return data as unknown as MatchSales;
    },
  });
}

/** Atomically hold seats for the signed-in fan. */
export function useCreateOrder(tenantId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      matchId: string;
      seatIds: string[];
      idempotencyKey: string;
    }): Promise<CreateOrderResult> => {
      const { data, error } = await supabase.rpc('create_order', {
        p_tenant_id: tenantId as string,
        p_match_id: input.matchId,
        p_seat_ids: input.seatIds,
        p_idempotency_key: input.idempotencyKey,
      });
      if (error) throw new Error(error.message);
      const row = data?.[0];
      if (!row) throw new Error('The order could not be created.');
      return row;
    },
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({
        queryKey: ['match-sales', tenantId, input.matchId],
      });
      void queryClient.invalidateQueries({ queryKey: ['match-catalog', tenantId] });
    },
  });
}

/** Release the caller's pending hold. */
export function useCancelMyOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (orderId: string): Promise<boolean> => {
      const { data, error } = await supabase.rpc('cancel_my_order', {
        p_order_id: orderId,
      });
      if (error) throw new Error(error.message);
      return Boolean(data);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['match-sales'] });
      void queryClient.invalidateQueries({ queryKey: ['match-catalog'] });
      void queryClient.invalidateQueries({ queryKey: ['my-order'] });
    },
  });
}

/** The caller's order with its held/valid ticket seats. */
export function useMyOrder(orderId: string | undefined) {
  return useQuery({
    queryKey: ['my-order', orderId],
    enabled: Boolean(orderId),
    refetchInterval: 10_000,
    queryFn: async (): Promise<MyOrder | null> => {
      const { data: order, error } = await supabase
        .from('orders')
        .select(
          'id,order_number,status,currency,subtotal,total,expires_at,paid_at,stripe_payment_intent_id',
        )
        .eq('id', orderId as string)
        .maybeSingle();

      if (error) throw new Error(error.message);
      if (!order) return null;

      const { data: tickets, error: ticketsError } = await supabase
        .from('tickets')
        .select('id,status,price,seat_id')
        .eq('order_id', orderId as string)
        .order('price');

      if (ticketsError) throw new Error(ticketsError.message);

      const seatIds = (tickets ?? []).map((ticket) => ticket.seat_id);
      const seatById = new Map<
        string,
        { seat_label: string; row_label: string; seat_number: number }
      >();

      if (seatIds.length > 0) {
        const { data: seats, error: seatsError } = await supabase
          .from('seats')
          .select('id,seat_label,row_label,seat_number')
          .in('id', seatIds);
        if (seatsError) throw new Error(seatsError.message);
        for (const seat of seats ?? []) seatById.set(seat.id, seat);
      }

      return {
        id: order.id,
        orderNumber: order.order_number,
        status: order.status,
        currency: order.currency,
        subtotal: order.subtotal,
        total: order.total,
        expiresAt: order.expires_at,
        paidAt: order.paid_at,
        stripePaymentIntentId: order.stripe_payment_intent_id,
        tickets: (tickets ?? []).map((ticket) => {
          const seat = seatById.get(ticket.seat_id);
          return {
            id: ticket.id,
            status: ticket.status,
            price: ticket.price,
            seatLabel: seat?.seat_label ?? null,
            rowLabel: seat?.row_label ?? null,
            seatNumber: seat?.seat_number ?? null,
          };
        }),
      };
    },
  });
}
