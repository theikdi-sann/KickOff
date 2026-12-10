import { useQuery } from '@tanstack/react-query';
import type { Database } from '@kickoff/shared';
import { supabase } from '@/lib/supabase';

type OrderStatus = Database['public']['Enums']['order_status'];
type TicketStatus = Database['public']['Enums']['ticket_status'];

export interface TicketSeat {
  seatLabel: string | null;
  rowLabel: string | null;
  seatNumber: number | null;
}

export interface TicketGate {
  id: string;
  name: string;
  code: string | null;
}

export interface MatchPass {
  ticketId: string;
  ticketStatus: TicketStatus;
  price: number;
  qrToken: string | null;
  orderId: string;
  orderNumber: string;
  currency: string;
  matchId: string;
  opponent: string;
  opponentShort: string;
  competition: string;
  season: string;
  kickOffAt: string;
  venueName: string;
  venueCity: string;
  seat: TicketSeat;
  zoneId: string | null;
  zoneName: string | null;
  /** Every gate attached to the seat's zone; the fan may use any of them. */
  gates: TicketGate[];
}

/** "NG-1, NG-2" — code when present, otherwise the gate name. */
export function ticketGateLabel(gates: TicketGate[]): string {
  return gates.map((gate) => gate.code?.trim() || gate.name).join(', ');
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  currency: string;
  subtotal: number;
  total: number;
  createdAt: string;
  expiresAt: string;
  paidAt: string | null;
  matchId: string | null;
  opponent: string | null;
  opponentShort: string | null;
  kickOffAt: string | null;
  venueName: string | null;
  tickets: (TicketSeat & { id: string; status: TicketStatus; price: number })[];
}

interface MatchRow {
  id: string;
  opponent: string;
  opponent_short: string;
  competition: string;
  season: string;
  kick_off_at: string;
  venue_id: string | null;
}

interface VenueRow {
  id: string;
  name: string;
  city: string;
}

interface SeatRow {
  id: string;
  zone_id: string;
  seat_label: string;
  row_label: string;
  seat_number: number;
}

interface ZoneRow {
  id: string;
  name: string;
}

interface GateRow {
  id: string;
  name: string;
  code: string | null;
  zone_id: string;
}

interface TicketRow {
  id: string;
  status: TicketStatus;
  price: number;
  qr_token: string | null;
  order_id: string;
  match_id: string;
  seat_id: string;
}

interface OrderRow {
  id: string;
  order_number: string;
  status: OrderStatus;
  currency: string;
  subtotal: number;
  total: number;
  created_at: string;
  expires_at: string;
  paid_at: string | null;
}

function seatOf(seatId: string, seats: Map<string, SeatRow>): TicketSeat {
  const seat = seats.get(seatId);
  return {
    seatLabel: seat?.seat_label ?? null,
    rowLabel: seat?.row_label ?? null,
    seatNumber: seat?.seat_number ?? null,
  };
}

function zoneIdOf(seatId: string, seats: Map<string, SeatRow>): string | null {
  return seats.get(seatId)?.zone_id ?? null;
}

/** Fetch the shared lookups (matches, venues, seats) for a set of tickets. */
async function loadLookups(tickets: TicketRow[]) {
  const matchIds = [...new Set(tickets.map((ticket) => ticket.match_id))];
  const seatIds = [...new Set(tickets.map((ticket) => ticket.seat_id))];

  const [matchesResult, seatsResult] = await Promise.all([
    matchIds.length === 0
      ? Promise.resolve({ data: [] as MatchRow[], error: null })
      : supabase
          .from('matches')
          .select('id,opponent,opponent_short,competition,season,kick_off_at,venue_id')
          .in('id', matchIds),
    seatIds.length === 0
      ? Promise.resolve({ data: [] as SeatRow[], error: null })
      : supabase
          .from('seats')
          .select('id,zone_id,seat_label,row_label,seat_number')
          .in('id', seatIds),
  ]);

  if (matchesResult.error) throw new Error(matchesResult.error.message);
  if (seatsResult.error) throw new Error(seatsResult.error.message);

  const matches = new Map<string, MatchRow>(
    ((matchesResult.data ?? []) as MatchRow[]).map(
      (match): [string, MatchRow] => [match.id, match],
    ),
  );
  const seats = new Map<string, SeatRow>(
    ((seatsResult.data ?? []) as SeatRow[]).map(
      (seat): [string, SeatRow] => [seat.id, seat],
    ),
  );

  const venueIds = [
    ...new Set(
      [...matches.values()].flatMap((match) => (match.venue_id ? [match.venue_id] : [])),
    ),
  ];
  const venuesResult =
    venueIds.length === 0
      ? { data: [] as VenueRow[], error: null }
      : await supabase.from('venues').select('id,name,city').in('id', venueIds);

  if (venuesResult.error) throw new Error(venuesResult.error.message);

  const venues = new Map<string, VenueRow>(
    ((venuesResult.data ?? []) as VenueRow[]).map(
      (venue): [string, VenueRow] => [venue.id, venue],
    ),
  );

  // Zone + gates for the seats above. Both are scoped by RLS to zones/gates on
  // the caller's own tickets, so this cannot widen what a fan may read.
  const zoneIds = [
    ...new Set([...seats.values()].map((seat) => seat.zone_id).filter(Boolean)),
  ];

  const [zonesResult, gatesResult] = await Promise.all([
    zoneIds.length === 0
      ? Promise.resolve({ data: [] as ZoneRow[], error: null })
      : supabase.from('zones').select('id,name').in('id', zoneIds),
    zoneIds.length === 0
      ? Promise.resolve({ data: [] as GateRow[], error: null })
      : supabase
          .from('gates')
          .select('id,name,code,zone_id')
          .in('zone_id', zoneIds)
          .order('name', { ascending: true }),
  ]);

  if (zonesResult.error) throw new Error(zonesResult.error.message);
  if (gatesResult.error) throw new Error(gatesResult.error.message);

  const zones = new Map<string, ZoneRow>(
    ((zonesResult.data ?? []) as ZoneRow[]).map(
      (zone): [string, ZoneRow] => [zone.id, zone],
    ),
  );

  const gatesByZone = new Map<string, TicketGate[]>();
  for (const gate of (gatesResult.data ?? []) as GateRow[]) {
    const list = gatesByZone.get(gate.zone_id) ?? [];
    list.push({ id: gate.id, name: gate.name, code: gate.code });
    gatesByZone.set(gate.zone_id, list);
  }

  return { matches, seats, venues, zones, gatesByZone };
}

/** The fan's live passes: valid or already checked-in tickets. */
export function useMyTickets() {
  return useQuery({
    queryKey: ['my-tickets'],
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async (): Promise<MatchPass[]> => {
      const { data: tickets, error } = await supabase
        .from('tickets')
        .select('id,status,price,qr_token,order_id,match_id,seat_id')
        .in('status', ['VALID', 'CHECKED_IN']);

      if (error) throw new Error(error.message);
      const rows = (tickets ?? []) as TicketRow[];
      if (rows.length === 0) return [];

      const orderIds = [...new Set(rows.map((ticket) => ticket.order_id))];
      const [ordersResult, lookups] = await Promise.all([
        supabase.from('orders').select('id,order_number,currency').in('id', orderIds),
        loadLookups(rows),
      ]);

      if (ordersResult.error) throw new Error(ordersResult.error.message);

      const orders = new Map(
        (ordersResult.data ?? []).map((order) => [order.id, order]),
      );

      return rows
        .map((ticket): MatchPass | null => {
          const match = lookups.matches.get(ticket.match_id);
          const order = orders.get(ticket.order_id);
          if (!match || !order) return null;
          const venue = match.venue_id ? lookups.venues.get(match.venue_id) : undefined;
          const zoneId = zoneIdOf(ticket.seat_id, lookups.seats);
          const zone = zoneId ? lookups.zones.get(zoneId) : undefined;
          return {
            ticketId: ticket.id,
            ticketStatus: ticket.status,
            price: ticket.price,
            qrToken: ticket.qr_token,
            orderId: ticket.order_id,
            orderNumber: order.order_number,
            currency: order.currency,
            matchId: ticket.match_id,
            opponent: match.opponent,
            opponentShort: match.opponent_short,
            competition: match.competition,
            season: match.season,
            kickOffAt: match.kick_off_at,
            venueName: venue?.name ?? '',
            venueCity: venue?.city ?? '',
            seat: seatOf(ticket.seat_id, lookups.seats),
            zoneId,
            zoneName: zone?.name ?? null,
            gates: zoneId ? lookups.gatesByZone.get(zoneId) ?? [] : [],
          };
        })
        .filter((pass): pass is MatchPass => pass !== null)
        .sort((a, b) => a.kickOffAt.localeCompare(b.kickOffAt));
    },
  });
}

/** One pass by ticket id (still protected by the fan's own-ticket RLS). */
export function useMyTicket(ticketId: string | undefined) {
  return useQuery({
    queryKey: ['my-ticket', ticketId],
    enabled: Boolean(ticketId),
    queryFn: async (): Promise<MatchPass | null> => {
      const { data: ticket, error } = await supabase
        .from('tickets')
        .select('id,status,price,qr_token,order_id,match_id,seat_id')
        .eq('id', ticketId as string)
        .maybeSingle();

      if (error) throw new Error(error.message);
      if (!ticket) return null;

      const row = ticket as TicketRow;
      const [orderResult, lookups] = await Promise.all([
        supabase
          .from('orders')
          .select('id,order_number,currency')
          .eq('id', row.order_id)
          .maybeSingle(),
        loadLookups([row]),
      ]);

      if (orderResult.error) throw new Error(orderResult.error.message);
      if (!orderResult.data) return null;

      const match = lookups.matches.get(row.match_id);
      if (!match) return null;
      const venue = match.venue_id ? lookups.venues.get(match.venue_id) : undefined;
      const zoneId = zoneIdOf(row.seat_id, lookups.seats);
      const zone = zoneId ? lookups.zones.get(zoneId) : undefined;

      return {
        ticketId: row.id,
        ticketStatus: row.status,
        price: row.price,
        qrToken: row.qr_token,
        orderId: row.order_id,
        orderNumber: orderResult.data.order_number,
        currency: orderResult.data.currency,
        matchId: row.match_id,
        opponent: match.opponent,
        opponentShort: match.opponent_short,
        competition: match.competition,
        season: match.season,
        kickOffAt: match.kick_off_at,
        venueName: venue?.name ?? '',
        venueCity: venue?.city ?? '',
        seat: seatOf(row.seat_id, lookups.seats),
        zoneId,
        zoneName: zone?.name ?? null,
        gates: zoneId ? lookups.gatesByZone.get(zoneId) ?? [] : [],
      };
    },
  });
}

/** The fan's orders, newest first, with the seats each holds. */
export function useMyOrders() {
  return useQuery({
    queryKey: ['my-orders'],
    staleTime: 15_000,
    refetchInterval: 30_000,
    queryFn: async (): Promise<OrderSummary[]> => {
      const { data: orders, error } = await supabase
        .from('orders')
        .select(
          'id,order_number,status,currency,subtotal,total,created_at,expires_at,paid_at',
        )
        .order('created_at', { ascending: false });

      if (error) throw new Error(error.message);
      const rows = (orders ?? []) as OrderRow[];
      if (rows.length === 0) return [];

      const orderIds = rows.map((order) => order.id);
      const { data: ticketRows, error: ticketsError } = await supabase
        .from('tickets')
        .select('id,status,price,qr_token,order_id,match_id,seat_id')
        .in('order_id', orderIds);

      if (ticketsError) throw new Error(ticketsError.message);
      const tickets = (ticketRows ?? []) as TicketRow[];
      const lookups = await loadLookups(tickets);

      const ticketsByOrder = new Map<string, TicketRow[]>();
      for (const ticket of tickets) {
        const list = ticketsByOrder.get(ticket.order_id) ?? [];
        list.push(ticket);
        ticketsByOrder.set(ticket.order_id, list);
      }

      return rows.map((order): OrderSummary => {
        const orderTickets = ticketsByOrder.get(order.id) ?? [];
        const match = orderTickets
          .map((ticket) => lookups.matches.get(ticket.match_id))
          .find((value): value is MatchRow => Boolean(value));
        const venue =
          match && match.venue_id ? lookups.venues.get(match.venue_id) : undefined;

        return {
          id: order.id,
          orderNumber: order.order_number,
          status: order.status,
          currency: order.currency,
          subtotal: order.subtotal,
          total: order.total,
          createdAt: order.created_at,
          expiresAt: order.expires_at,
          paidAt: order.paid_at,
          matchId: match?.id ?? null,
          opponent: match?.opponent ?? null,
          opponentShort: match?.opponent_short ?? null,
          kickOffAt: match?.kick_off_at ?? null,
          venueName: venue?.name ?? null,
          tickets: orderTickets.map((ticket) => ({
            id: ticket.id,
            status: ticket.status,
            price: ticket.price,
            ...seatOf(ticket.seat_id, lookups.seats),
          })),
        };
      });
    },
  });
}
