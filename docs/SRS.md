# Software Requirements Specification (SRS) & System Architecture

**Project:** Multi-Tenant Football Ticketing Platform

**Stack:** React Native (Expo) · Next.js · Supabase (PostgreSQL, Auth, RLS, Realtime, `pg_cron`, Edge Functions) · Stripe Connect

---

## 1. System Overview

A multi-tenant SaaS ticketing platform enabling football clubs (tenants) to manage stadiums, granular 2D seating maps, match schedules, dynamic zone pricing, high-concurrency online ticket sales, peer-to-peer ticket transfers, and match-day QR gate check-ins. All clubs share a single PostgreSQL database with strict tenant isolation enforced at the schema level (composite keys) and access level (Row Level Security).

---

## 2. System Architecture Draft

### High-Level Component Diagram

```text
┌───────────────────────────┐       ┌───────────────────────────┐       ┌───────────────────────────┐
│   Fan & Gate Mobile App   │       │     Club Admin Portal     │       │   Platform Admin Portal   │
│   (React Native / Expo)   │       │         (Next.js)         │       │         (Next.js)         │
└─────────────┬─────────────┘       └─────────────┬─────────────┘       └─────────────┬─────────────┘
              │                                   │                                   │
              │ Direct Reads (RLS)                │ Direct CRUD (RLS)                 │ Authenticated HTTP
              │ Low-Latency RPCs                  │ Bulk Seat Inserts                 │ (JWT Verified)
              │ Realtime Seat Map                 │                                   │
              ▼                                   ▼                                   ▼
┌───────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                      SUPABASE PLATFORM                                            │
│                                                                                                   │
│  ┌──────────────────────┐   ┌───────────────────────────────┐   ┌──────────────────────────────┐  │
│  │   Supabase Auth      │   │   PostgREST + Realtime        │   │  Edge Functions (Deno / TS)  │  │
│  │  (JWT / auth.users)  │   │  - Public Catalog & Seat Map  │   │  - create-checkout           │  │
│  └──────────────────────┘   │  - Live ticket status stream  │   │  - stripe-webhook (no JWT)   │  │
│                             │  - RPC: transfer_ticket       │   │  - platform-admin/*          │  │
│                             │  - RPC: checkin_ticket        │   │  - send-notification         │  │
│                             └───────────────┬───────────────┘   └──────────────┬───────────────┘  │
│                                             │                                  │                  │
│                                             ▼                                  ▼                  │
│  ┌─────────────────────────────────────────────────────────────────────────────────────────────┐  │
│  │                             PostgreSQL Database (ACID Core)                                 │  │
│  │                                                                                             │  │
│  │  [public schema - RLS Enabled]                    [platform schema - Hidden from PostgREST] │  │
│  │   • tenants, profiles, fans, staff, RBAC           • platform.staff                         │  │
│  │   • venues, zones, seats, gates                    • platform.audit_logs                    │  │
│  │   • matches, match_zone_prices, gate_assignments                                            │  │
│  │   • orders, tickets (Partial Unique Indexes)      [pg_cron]                                 │  │
│  │   • SECURITY DEFINER RPCs                          • expire_pending_orders() every 1 min    │  │
│  └─────────────────────────────────────────────────────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────────────────────────────────┬───────────────────┘
                                                                                │
                                                                                ▼
                                                                   ┌─────────────────────────┐
                                                                   │     Stripe Connect      │
                                                                   │  (PaymentIntents &      │
                                                                   │   Signed Webhooks)      │
                                                                   └─────────────────────────┘

```

### Architectural Layer Responsibilities

| Layer | Technology | Responsibility |
| --- | --- | --- |
| **Client Apps** | React Native (Expo), Next.js | Render 2D SVG seat maps (`react-native-svg`), subscribe to Realtime updates, invoke RPCs and Edge Functions. Never hold `service_role` keys. |
| **API & Auth Gateway** | Supabase Auth + PostgREST | Authenticate users via JWT, enforce RLS on direct table reads/writes, expose `SECURITY DEFINER` RPCs. |
| **Serverless Backend** | Supabase Edge Functions (Deno) | Orchestrate external HTTP calls (Stripe Connect, webhooks, email/push notifications) and execute privileged `platform` schema operations. |
| **Atomic Data Layer** | PostgreSQL + `SECURITY DEFINER` RPCs | Enforce multi-tenant isolation, execute multi-table ACID transactions, and prevent double-bookings via partial unique indexes. |
| **Background Jobs** | PostgreSQL `pg_cron` | Run recurring database maintenance (releasing expired 10-minute seat holds) inside Postgres with zero cold starts. |

---

## 3. User Actors & Roles

| Actor | Scope | Primary Responsibilities |
| --- | --- | --- |
| **Platform Staff** (`SUPER_ADMIN`, `OPERATIONS`, `FINANCE`, `SUPPORT`) | Global (`platform` schema) | Onboard/suspend clubs, configure `application_fee_bps`, monitor payouts, and maintain immutable audit logs. |
| **Club Admin / Manager** (`staff`) | Single Tenant | Manage venues, zones, bulk-generated physical seats, matches, dynamic zone pricing, staff roles, and gate assignments. |
| **Gate Staff** (`staff`) | Single Tenant | Scan and validate fan QR tickets at assigned stadium gates on match day. |
| **Fan** (`fans`) | Per-Tenant Profile | Browse fixtures, select seats on a 2D map, purchase tickets, access active QR passes, and transfer tickets. |

---

## 4. Functional Requirements

### FR-1: Multi-Tenancy & Platform Administration

* **FR-1.1 Tenant Onboarding:** Platform staff manage clubs (`tenants`) with isolated branding (`slug`, `logo_url`, `primary_color`), localization (`currency`, `locale`, `timezone`), and Stripe Connect config (`stripe_account_id`, `application_fee_bps`).
* **FR-1.2 Privileged Execution & Audit Logging:** All platform admin actions (`onboard-tenant`, `update-tenant-status`, `update-fee-bps`) execute through dedicated Edge Functions that verify the caller's JWT against `platform.staff` (`status = 'ACTIVE'` and required `platform_role`) and atomically write to `platform.audit_logs`.

### FR-2: Identity & Role-Based Access Control (RBAC)

* **FR-2.1 Unified Identity:** Users authenticate once via Supabase Auth (`auth.users` / `profiles`) and can link to `fans` or `staff` across multiple tenants.
* **FR-2.2 Dynamic Club RBAC:** Clubs define custom `roles` mapped to `capabilities` (`MANAGE_MATCHES`, `MANAGE_GATES`, `VIEW_ORDERS`, `SCAN_TICKETS`) and assign them via `staff_roles` with effective date ranges.
* **FR-2.3 Active Role Uniqueness:** Enforced by partial unique index `uq_active_staff_role` (`WHERE assignment_status = 'ACTIVE'`).

### FR-3: Venues, Zones & Granular Seating

* **FR-3.1 Venue Management:** Clubs manage multiple `venues` with at most one default venue per tenant (`uq_venues_one_default`).
* **FR-3.2 Bulk Seat Generation:** Creating a zone bulk-inserts physical `seats` (`row_label`, `seat_number`, `seat_label`) using `rows_count`, `seats_per_row`, and `start_row`.
* **FR-3.3 Seat Metadata & 2D Coordinates:** Each seat stores `seat_type` (`STANDARD`, `WHEELCHAIR`, `COMPANION`, `OBSTRUCTED_VIEW`, `VIP`), `is_active`, and grid coordinates (`pos_x`, `pos_y`).
* **FR-3.4 Gate Configuration:** Physical entry `gates` are linked to `zones`.

### FR-4: Match Scheduling, Pricing & Operations

* **FR-4.1 Fixture Management:** Clubs schedule `matches` (`DRAFT`, `SCHEDULED`, `LIVE`, `FINISHED`, `POSTPONED`, `CANCELLED`) with `kick_off_at`, `gates_open_at`, `sales_open_at`, and `sales_close_at`. `venue_id` is nullable for away games.
* **FR-4.2 Kickoff Conflict Prevention:** Enforced by partial unique index `uq_matches_active_kickoff` (`WHERE status NOT IN ('CANCELLED', 'POSTPONED')`).
* **FR-4.3 Dynamic Zone Pricing:** Per-match pricing is stored in `match_zone_prices` (`decimal(10, 2)`).
* **FR-4.4 Gate Staffing:** `gate_assignments` assigns `staff` to `gates` per match, using PK `(tenant_id, match_id, staff_id)` to prevent double-booking staff.

### FR-5: High-Concurrency Checkout, Orders & Transfers

* **FR-5.1 Live Seat Availability:** Initial zone availability (`AVAILABLE`, `HELD`, `SOLD`) is fetched via SQL join on `seats` and active `tickets`. Live updates stream via **Supabase Realtime** (`postgres_changes` on `tickets` filtered by `match_id`).
* **FR-5.2 Atomic 10-Minute Seat Hold (`create-checkout` Edge Function + RPC):**
1. Client calls `create-checkout` with JWT, `tenant_id`, `match_id`, and `seat_ids[]`.
2. Edge Function calls Postgres RPC `hold_seats_and_create_order` to validate `match_zone_prices`, insert a `PENDING` order (`expires_at = now() + 10 min`), and insert `HELD` tickets with **`qr_token = NULL`**.
3. Concurrent holds on the same seat fail immediately via `uq_match_seat_active` (`23505 unique_violation`), returning `409 Conflict`.
4. Edge Function creates a Stripe Connect `PaymentIntent` (converting `decimal` to integer minor units), saves `stripe_payment_intent_id`, and returns `client_secret`. If Stripe fails, a compensating RPC cancels the order and releases the seats.


* **FR-5.3 Payment Confirmation (`stripe-webhook` Edge Function + RPC):**
* Deployed with `verify_jwt = false`; validates requests strictly via `Stripe-Signature` (`stripe.webhooks.constructEventAsync`).
* On `payment_intent.succeeded`, invokes an idempotent RPC to update `orders.status` (`PENDING` → `PAID`), update `tickets.status` (`HELD` → `VALID`), and generate cryptographic `qr_token` values.


* **FR-5.4 Automatic Hold Expiration (`pg_cron`):** Runs every 1 minute to flip expired `PENDING` orders (`expires_at < now()`) and their `HELD` tickets to `EXPIRED`, immediately releasing seats.
* **FR-5.5 Peer-to-Peer Ticket Transfers (`transfer_ticket` RPC):** Updates `tickets.fan_id` to the recipient while preserving the original buyer in `orders.fan_id`, and immediately rotates `qr_token`.

### FR-6: Match-Day Gate Check-In

* **FR-6.1 Atomic QR Validation (`checkin_ticket` RPC):** Verifies `has_capability(tenant_id, 'SCAN_TICKETS')` and atomically updates `tickets` (`status = 'CHECKED_IN'`, `checked_in_at`, `checked_in_by`, `checked_in_gate_id`) where `status = 'VALID'`.
* **FR-6.2 Anti-Passback:** Any scan returning 0 updated rows triggers a denial screen explaining whether the ticket is invalid, for the wrong match, or already checked in.

---

## 5. Non-Functional Requirements (NFRs)

| Category | Requirement |
| --- | --- |
| **Tenant Isolation** | Enforced at both schema level (composite PKs/FKs with `tenant_id`) and query level (RLS with `SECURITY DEFINER` helpers `is_tenant_staff` and `has_capability`). |
| **Concurrency & Integrity** | Zero double-bookings guaranteed by 4 PostgreSQL partial unique indexes (`uq_match_seat_active`, `uq_matches_active_kickoff`, `uq_active_staff_role`, `uq_venues_one_default`). |
| **Transaction Safety** | Edge Functions never hold open DB transactions across third-party HTTP calls (Stripe). All locking happens inside single-call Postgres RPCs. |
| **Edge Function & API Security** | Direct client writes to `orders` and `tickets` are denied by RLS. All user-facing Edge Functions validate JWTs via `supabase.auth.getUser()`. Secrets (`SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_WEBHOOK_SECRET`) are stored exclusively in Supabase Edge Function Secrets. `platform` schema is hidden from PostgREST. |
| **QR Token Integrity** | `tickets.qr_token` is nullable (`text [null, unique]`) and generated only when a ticket transitions to `VALID`, ensuring unpaid `HELD` rows are never scannable. |
| **Mobile Performance** | React Native loads seats per zone (not per stadium) and renders the 2D grid via `react-native-svg` with pinch/pan gestures. |

---

## 6. Out of Scope (Phase 2 Roadmap)

* Club merchandise store (`products`, `product_variants`, `order_items`) in unified checkout.
* Discount codes and promotional vouchers (`coupons`).
* Full ticket transfer audit log (`ticket_transfers`).
* Season tickets and automated seat-renewal workflows.
