# Documentation Quality & Testability Review — `docs/SRS.md`

**Review date:** 2026-11-27  
**Scope:** `docs/SRS.md` only (SRS + embedded architecture)  
**Repository state:** branch `main`, commit `9682d6d`, working tree (companion docs deleted; this review is therefore SRS-only)  
**Mode:** review only — no source document was modified

> **Bottom line:** this SRS describes a different system from the one in the repository. It is not a wording problem; it is a model problem. A test generator following it would produce mostly failing tests against tables, RPCs, statuses and Edge Functions that do not exist, while missing the flows that do.

---

## 1. Scorecard

| Document | Role | Requirements reviewed | Ambiguity | Untestable | Missing criteria | Conflicts with code | Readiness |
|---|---|---:|---:|---:|---:|---:|---|
| `docs/SRS.md` | SRS + architecture hybrid | 26 (20 FR + 6 NFR) | 17 | 19 | 15 | 16 | **F — NOT READY** |

Counts are at requirement level; one requirement can contribute to several columns. “Conflicts with code” counts distinct behavioural contradictions, not every wrong identifier.

**Verdict: NOT READY for `/testgen`.** The document cannot be used as a test oracle until the model-level contradictions are resolved. Rewriting wording alone will not fix it.

---

## 2. Top 10 findings by severity

| # | ID | Severity | Section | Issue | Proposed fix |
|---|---|---|---|---|---|
| 1 | C01 | Critical | §3, FR-1.2 | Invented platform authority (`platform.staff`, four platform roles, `platform.audit_logs`) | Replace with `public.platform_admins` + platform RPCs (`REQ-101…103`) |
| 2 | C02 | Critical | FR-2.2, FR-2.3 | Invented RBAC (date-ranged assignments, `assignment_status`, `uq_active_staff_role`) | Replace with `staff_members` + `staff_roles` + `staff_role_capabilities` (`REQ-105`) |
| 3 | C08 | Critical | FR-5.2 | Invented checkout: `create-checkout`, `hold_seats_and_create_order`, PaymentIntent, `HELD` tickets | Describe `create_hold` → `stripe-checkout` → Stripe Checkout Session (`REQ-113…114`) |
| 4 | C09 | Critical | FR-5.3, FR-5.4 | Wrong webhook event and impossible ticket states (`HELD`, `EXPIRED`) | Describe `checkout.session.completed/expired/...` and order cancellation (`REQ-115…116`) |
| 5 | C10 | Critical | FR-6.1 | Invented `checkin_ticket`, `SCAN_TICKETS`, `CHECKED_IN` | Describe `scan_ticket`, `operate_gate`, ticket `used`, `scan_events` (`REQ-118`) |
| 6 | C03 | Critical | §3, FR-2.1, FR-5.5 | Fans described as per-tenant; `tickets.fan_id`; transfer flow absent from code | Fix identity model to global `fans` + per-club `staff_members`; move transfer out of scope (`REQ-104`, `REQ-119`) |
| 7 | C04 | Critical | FR-3.3, FR-5.1 | Invented seat metadata (`seat_type`, `pos_x`, `pos_y`, `is_active`, status flags) | Describe real `venue_seats`/`seats` + derived `seat_availability` (`REQ-108`, `REQ-112`) |
| 8 | C05 | Critical | FR-4.3, FR-5.2 | Prices as `decimal(10,2)`; real schema is integer minor units | Restate all money in minor units (`REQ-111`) |
| 9 | C11 | Critical | FR-5.5 | `transfer_ticket` does not exist | Either implement with acceptance criteria or declare out of scope (`REQ-119`) |
| 10 | C12 | Critical | FR-5.1, §2 | Claims Realtime; mobile actually polls every 3 s, with no stale indicator | Describe polling, and add a stale rule only if the product requires one (`REQ-112`) |

Also critical but outside the top 10: match lifecycle (C06), gate staffing (C07), duplicate-free index claims (C13), venue/home index (C14), service inventory (C15).

---

## 3. Full findings

### Critical (blocks test generation)

| ID | Section | Exact problematic text | Why it blocks testing | Fix |
|---|---|---|---|---|
| C01 | §3, FR-1.2 | “Platform Staff (`SUPER_ADMIN`, `OPERATIONS`, `FINANCE`, `SUPPORT`) … Global (`platform` schema)” · “verify the caller's JWT against `platform.staff` (`status = 'ACTIVE'` and required `platform_role`) and atomically write to `platform.audit_logs`.” | No `platform` schema, no `platform.staff`, no platform role enum. Real model: `public.platform_admins(user_id)` and `public.audit_logs`. | `REQ-101…103` |
| C02 | FR-2.2, FR-2.3 | “assign them via `staff_roles` with effective date ranges” · “partial unique index `uq_active_staff_role` (`WHERE assignment_status = 'ACTIVE'`)” | `staff_members` has no dates/status; `staff_roles` is a role catalogue, not an assignment. Capabilities are lowercase (`manage_matches`, `operate_gate`, …), not `MANAGE_MATCHES`. | `REQ-105` |
| C03 | §3, FR-2.1, FR-5.5 | “Fan (`fans`) … Per-Tenant Profile” · “link to `fans` or `staff` across multiple tenants” · “Updates `tickets.fan_id`” | `fans` is a global person row (1:1 with `profiles`); membership is per tenant. `tickets` and `orders` use `user_id`, not `fan_id`. | `REQ-104`, `REQ-119` |
| C04 | FR-3.3, FR-5.1, NFR Mobile | “`seat_type` (`STANDARD`, …), `is_active`, and grid coordinates (`pos_x`, `pos_y`)” · “Initial zone availability (`AVAILABLE`, `HELD`, `SOLD`)” | No such seat columns; `seats.status` and `seat_status` were dropped in `0043`. Availability is derived by `seat_availability`, not a seat enum. | `REQ-108`, `REQ-112` |
| C05 | FR-4.3, FR-5.2 | “`match_zone_prices` (`decimal(10, 2)`)” · “converting `decimal` to integer minor units” | All money is already integer minor units (`price_minor_units`, `amount_minor_units`, `application_fee_amount`). A decimal-based test would assert the wrong type and rounding. | `REQ-111` |
| C06 | FR-4.1, FR-4.2 | “`matches` (`DRAFT`, `SCHEDULED`, `LIVE`, `FINISHED`, `POSTPONED`, `CANCELLED`) with `kick_off_at`, `gates_open_at`, `sales_open_at`, and `sales_close_at`. `venue_id` is nullable for away games.” · “`uq_matches_active_kickoff`” | Real enum is `upcoming/live/completed/postponed/cancelled`; column is `kickoff_at`; no sales/gates window columns (sales lock is a setting, `kickoff_lock_minutes`); `venue_id` is `NOT NULL`; the kickoff index does not exist. | `REQ-110` |
| C07 | FR-3.4, FR-4.4 | “Physical entry `gates` are linked to `zones`.” · “`gate_assignments` assigns `staff` to `gates` per match, using PK `(tenant_id, match_id, staff_id)`” | Gates belong to a venue (`venues.venue_zone_id`, later `gate.venue_zone_id`) and are assigned to fixtures through `match_gates(match_id, gate_id)`. There is no staff-to-gate assignment table. | `REQ-109` |
| C08 | FR-5.2 | “`create-checkout` Edge Function + RPC” · “RPC `hold_seats_and_create_order`” · “insert a `PENDING` order … and insert `HELD` tickets with `qr_token = NULL`” · “creates a Stripe Connect `PaymentIntent` … returns `client_secret`” | Real path: `create_hold(match_id, seat_ids[])` returns a hold; `stripe-checkout({holdId})` creates the order and a Stripe **Checkout Session**; returns `url`; no `HELD` tickets exist. | `REQ-113…114` |
| C09 | FR-5.3, FR-5.4 | “On `payment_intent.succeeded`” · “update `tickets.status` (`HELD` → `VALID`)” · “flip … their `HELD` tickets to `EXPIRED`” | Webhook handles `checkout.session.completed`, `.expired`, `.async_payment_failed`, `charge.refunded`; tickets are `valid/used/void`; expiry cancels orders, it does not write an `EXPIRED` ticket state. | `REQ-115…116` |
| C10 | FR-6.1 | “`checkin_ticket` RPC … `has_capability(tenant_id, 'SCAN_TICKETS')` … `tickets` (`status = 'CHECKED_IN'`, `checked_in_at`, `checked_in_by`, `checked_in_gate_id`)” | Real RPC is `scan_ticket`, capability is `operate_gate`, result state is `used` + `used_at`, and audit lives in append-only `scan_events`. | `REQ-118` |
| C11 | FR-5.5 | “`transfer_ticket` RPC: Updates `tickets.fan_id` to the recipient … and immediately rotates `qr_token`.” | No `transfer_ticket` RPC, no recipient model, no transfer UI. The mobile legal copy says transfers happen “only through the club”. A test generator would test a non-feature. | `REQ-119` |
| C12 | FR-5.1, §2 | “Live updates stream via **Supabase Realtime** (`postgres_changes` on `tickets` filtered by `match_id`)” | No Realtime publication or subscription exists; the seat screen refetches `seat_availability` every 3 s. There is no stale indicator in the current tree. | `REQ-112` |
| C13 | NFR Concurrency | “Zero double-bookings guaranteed by 4 PostgreSQL partial unique indexes (`uq_match_seat_active`, `uq_matches_active_kickoff`, `uq_active_staff_role`, `uq_venues_one_default`).” | None of those index names exist. Real guarantees: `seat_holds_active_seat_idx`, unique `order_seats(order_id, seat_id)`, `tickets_one_live_seat_idx`, plus row locking in `create_order_from_hold`. | `NFR-102` |
| C14 | FR-3.1, FR-4.2 | “at most one default venue per tenant (`uq_venues_one_default`)” · “`uq_matches_active_kickoff`” | Real index is `venues_one_home_per_club (tenant_id) WHERE is_home`; there is no kickoff-conflict index. | `REQ-107`, `REQ-110` |
| C15 | §2 diagram | “`create-checkout` · `stripe-webhook` · `platform-admin/*` · `send-notification`” | Real functions include `stripe-checkout`, `stripe-webhook`, `stripe-onboard`, `send-kickoff-reminders`; there is no `create-checkout`, `platform-admin/*` or `send-notification`. | `REQ-113`, `REQ-115`, `REQ-103` |

### High (will produce low-value or misleading tests)

| ID | Section | Exact problematic text | Issue | Fix |
|---|---|---|---|---|
| H01 | Whole doc | No acceptance criteria section; e.g. “If Stripe fails, a compensating RPC cancels the order and releases the seats.” | No WHEN/THEN for the compensation itself (timeout, failed compensation, retry), no failure path for any FR. | Add acceptance + failure cases to every `REQ-*`; `REQ-113…117` model the pattern |
| H02 | NFR Mobile | “loads seats per zone (not per stadium) and renders the 2D grid … with pinch/pan gestures” | No device, no p95, no cold/warm start, no payload limit; “2D SVG seat map” is not what the mobile screen renders (react-native-svg is used for QR only). | `NFR-103` |
| H03 | §6 | “Out of Scope (Phase 2 Roadmap)” lists only merchandise, coupons, transfer audit, season tickets | Omits shipped, test-critical scope: refunds/cancellation, staff creation, fan suspend/soft-delete, notifications, retention, MFA. | Add shipped scope + explicit non-goals; `REQ-117`, `NFR-106…108` |
| H04 | NFR Security | “All user-facing Edge Functions validate JWTs via `supabase.auth.getUser()`.” | Overbroad and untestable: webhook intentionally has no JWT; health/metrics have different guards. No token lifetime, rate limit, replay window or secret-rotation requirement. | `NFR-104` |
| H05 | FR-1.1, NFR | “localization (`currency`, `locale`, `timezone`)” | No language set, fallback, date/time rendering, accessibility target or privacy/retention rule. | `NFR-106…107` |
| H06 | §3, FR-2, NFR | “Club Admin / Manager (`staff`)”, “Platform Staff”, “Fan”, `roles` vs `staff_roles` | No glossary; the same words mean different tables. “staff” is a membership, not a role; “fan” is global, not per tenant. | Add a glossary; use `staff_member`, `staff_role`, `fan`, `platform_admin` consistently |
| H07 | Whole doc | Local IDs only (`FR-5.2`, NFR table rows unnamed) | No stable requirement IDs, no test links, no cross-document traceability; NFR rows cannot be referenced by a test. | Use `REQ-101…` and `NFR-101…` (see §5) |
| H08 | FR-6.2 | “denial screen explaining whether the ticket is invalid, for the wrong match, or already checked in” | Real outcomes also include `wrong_zone`, `void`, gates closed (`kickoff ±2h`), inactive gate, unassigned fixture; “denial screen” has no observable text/code. | `REQ-118` |

### Medium

| ID | Section | Exact problematic text | Issue | Fix |
|---|---|---|---|---|
| M01 | Title/§2 | “Software Requirements Specification (SRS) & System Architecture” · “System Architecture Draft” | Two document roles in one file, marked “Draft”, with an architecture diagram that is wrong. | Split SRS and architecture; delete “Draft” once reviewed |
| M02 | §6 | “Phase 2 Roadmap” | No dates, owners, acceptance or dependency; transfer audit is out of scope while transfer itself is in scope and unimplemented. | State “not scheduled”; align with `REQ-119` |
| M03 | FR-5.2 step 3 | “returning `409 Conflict`” | Only one error code defined; no 422 (invalid seats), 401/403, 409 stale hold, 503 Stripe. | Add an error table to `REQ-113…115` |
| L01 | NFR QR | “`text [null, unique]`” | Not valid schema notation; actual column is `qr_nonce text not null unique`. | `NFR-105` |
| L02 | §2 layer table | “with zero cold starts” | Marketing claim, not testable. | Remove or replace with a latency SLO |

---

## 4. Structural and traceability assessment

- **No revision metadata:** no status, owner, approval date or change log. The document cannot be cited as an approved baseline.
- **No glossary:** the same term changes meaning between sections (`staff`, `role`, `fan`, `platform staff`).
- **No acceptance criteria:** every FR is a paragraph of intended behaviour, not a pass/fail statement. There is no “Given/When/Then”, no error table, no limits table.
- **Mixed roles:** SRS, architecture diagram, layer responsibilities and roadmap in one file. Architecture belongs in `ARCHITECTURE.md`; ADR decisions belong in `docs/adr/`.
- **No stable IDs for testgen:** `FR-*` and unlabelled NFR rows cannot be linked from `/testgen` or `/reqtrace`. Use the reserved range `REQ-101…` below (the existing product set already uses `REQ-01…REQ-046`).
- **No cross-references:** no links to schema, RPCs, Edge Functions, tests or ADRs. Every claim is unreferenced, which is why the drift went unnoticed.
- **Out-of-scope list is not a scope boundary:** it omits features that exist and features that are missing, so it cannot be used to decide whether a test is in scope.

---

## 5. Paste-ready replacement requirements

The blocks below are written to be testable and to match the repository. Limits marked **(current code)** are constants already in the code; targets marked **(proposed)** need product approval before they become requirements.

> Replace the corresponding FR/NFR content with these blocks. Do not paste them into code or tests until the team accepts the proposed target values.

### REQ-101 — Tenant provisioning

**When** a platform operator calls `provision_tenant(name, slug, currency, locale, timezone)`, **then** a `tenants` row exists with `status = 'active'` and `application_fee_bps = 0`.

**Acceptance**
- `slug` matches `^[a-z0-9]+(-[a-z0-9]+)*$`; an invalid slug returns SQLSTATE `22023`.
- A repeated non-tombstone slug **updates that tenant's name and returns its id** (current `on conflict (slug) do update`); it does not create a second row.
- A slug belonging to an erased club returns `55000` and the tombstone remains.
- `currency` matches `^[A-Z]{3}$`; `locale` is non-empty; `timezone` exists in `pg_timezone_names`.
- A caller who is neither a platform operator nor the service role receives `42501`.
- **Gap:** `provision_tenant` writes no `audit_logs` row today. If FR-1.2 is to mean “all platform actions are audited”, add `tenant.provisioned` and test it; do not claim it until then.

### REQ-102 — Tenant status and platform fee

**When** a platform operator calls `set_tenant_status(id, status)`, **then** only `active | suspended` is accepted, the row changes, and one `tenant.status_changed` audit row records the old and new value.

**When** a platform operator calls `set_application_fee_bps(id, fee_bps)`, **then** `0 ≤ fee_bps ≤ 10000`, the row changes, and one `tenant.fee_changed` audit row records the old and new value.

**Acceptance**
- A non-operator receives `42501`; an unknown id receives `P0002`; an erased tenant receives `55000`.
- `fee_bps` outside `0…10000` returns `22023`.
- A later fee change does not alter `orders.application_fee_amount` on existing orders.
- A suspended club’s public read returns `status = 'suspended'`. **Gap:** `stripe-checkout` selects `tenants.status` but does not refuse a suspended club; define whether suspension blocks new sales and test it before claiming that it does.

### REQ-103 — Platform guard and audit

**When** any platform operation is invoked, **then** authority is read from `public.platform_admins` for `auth.uid()`; no client can read or write `platform_admins` directly; every mutation writes one row to `public.audit_logs` in the same transaction as the change.

**Acceptance**
- A signed-in non-member receives `42501` for every platform RPC and for `stripe-onboard`.
- `platform_admins` returns zero rows to an authenticated client (RLS on, no policies).
- Removing the membership takes effect on the next request, not only at token refresh.
- Audit rows contain `actor_id`, `action`, `entity`, `entity_id`, `metadata`, and are not updated or deleted by clients.

### REQ-104 — Identity model

**Then** identity is global and membership is per club:
- one `profiles` row per `auth.users` row;
- at most one `fans` row per profile;
- zero or one `staff_members` row per `(profile, tenant)`;
- one person may be a fan and a staff member of several clubs.

**Acceptance**
- Deleting or soft-deleting a fan leaves `profiles` and `fans` rows in place and blocks sign-in.
- `tickets.user_id` and `orders.user_id` identify the purchaser; there is no `fan_id` column.
- A role update cannot turn a fan (`customer`) into staff; it returns `customer_not_staff`.
- Staff accounts are created only through `POST /admin-users` by an administrator holding `manage_staff`.

### REQ-105 — Custom staff roles and capabilities

**When** a caller holding `manage_staff` invokes `admin_create_role(code, name, capabilities[])`, **then** one `staff_roles` row and one `staff_role_capabilities` row per capability are created.

**Acceptance**
- `code` matches `^[a-z][a-z0-9_]{1,30}$`; `admin`, `gatekeeper` and `customer` are reserved (`22023`).
- Capabilities are drawn only from: `manage_staff, operate_gate, manage_matches, manage_venues, publish_news, refund_orders, read_audit, manage_settings, export_data, view_reports`.
- An unknown capability returns `22023`; granting a capability the caller does not hold returns `42501`.
- A duplicate `(tenant_id, code)` returns `23505`.
- Deactivating a role (`active = false`) removes its capabilities from every member on the next request; assignments have no effective-date range and no `assignment_status`.
- Built-in `admin` holds all ten capabilities; built-in `gatekeeper` holds `operate_gate`.
- `has_capability(name)` is the only role predicate; `is_admin()` means “holds all ten”.

### REQ-106 — Fan lifecycle

**When** an administrator holding `manage_staff` sets a fan to `suspended`, **then** the auth user is banned, `fans.status = 'suspended'`, `suspended_at` is set, and `admin.user.suspend` is audited.

**When** the administrator sets the fan to `active`, **then** the ban is cleared, `fans.status = 'active'`, and `admin.user.restore` is audited.

**When** the administrator soft-deletes the fan, **then** the auth user is soft-deleted, `fans.status = 'deleted'`, `deleted_at` is set, and `admin.user.delete` is audited.

**Acceptance**
- A suspended or deleted fan cannot sign in or refresh a token; an already-issued access token may work until expiry.
- A deleted fan cannot be restored (`409`); the profile and audit rows remain.
- Orders, tickets, payments and refunds are not changed by suspend or soft delete.
- A fan row shows `FAN`, `FAN · SUSPENDED` or `FAN · DELETED` and the matching actions.

### REQ-107 — Venues and home ground

**When** an administrator creates a venue, **then** it belongs to exactly one tenant; at most one venue per tenant has `is_home = true`, enforced by `venues_one_home_per_club`.

**Acceptance**
- Inserting a second `is_home = true` venue for the same tenant returns `23505`.
- A venue from another tenant cannot be read or written (RLS returns zero rows / `42501`).
- A venue can carry `venue_zones` and `venue_seats`.

### REQ-108 — Zones, seats and bulk generation

**When** an administrator saves a venue zone with `rows[]` and `seats_per_row`, **then** the database creates one `venue_seats` row per row/number pair with `row_label` and `number`.

**Acceptance**
- `1 ≤ seats_per_row ≤ 200` **(current code)**.
- `(venue_zone_id, row_label, number)` is unique; a duplicate returns `23505`.
- Fixture creation clones the venue layout into match-scoped `zones`/`seats`; a played fixture is never rewritten.
- Seats have no `seat_type`, `is_active`, `pos_x`, `pos_y` or `status`; the client renders `row_label + number` and derives availability from `seat_availability`.
- A seat from another match is rejected by the hold path (`23505`).

### REQ-109 — Gates and fixture assignment

**When** an administrator creates a gate, **then** it belongs to a venue and may point at one `venue_zone_id`; **when** the gate is assigned to a fixture, **then** a `match_gates(match_id, gate_id)` row is written.

**Acceptance**
- `match_gates` has primary key `(match_id, gate_id)`; a duplicate assignment returns `23505`.
- A gate can be assigned only to a fixture at the same venue.
- There is no staff-to-gate assignment table; any member with `operate_gate` may scan at an assigned gate.
- An inactive gate is refused (`P0001`); an unassigned gate is refused (`P0001`).

### REQ-110 — Match lifecycle and scheduling

**When** an administrator creates a fixture, **then** `venue_id` is required and the fixture starts in `upcoming`.

**Acceptance**
- Allowed statuses: `upcoming | live | completed | postponed | cancelled`.
- `kickoff_at` is required; the column is `kickoff_at`, not `kick_off_at`.
- There are no `gates_open_at` / `sales_open_at` / `sales_close_at` columns; sales close `kickoff_lock_minutes` before kickoff **(current code: 15)**.
- A fixture can be moved to `postponed` or `cancelled` only through the guarded admin RPC; a `completed` fixture cannot be edited into a sellable state.
- There is no database uniqueness constraint on kickoff time.

### REQ-111 — Pricing and money

**Then** every money value is an integer in the tenant currency’s minor unit:
`match_zone_prices.price_minor_units`, `order_seats.price_minor_units`, `orders.amount_minor_units`, `orders.application_fee_amount`.

**Acceptance**
- No `decimal` money column exists; a price of THB 250.00 is stored as `25000`.
- `price_minor_units ≥ 0`; an unpriced zone is refused by `create_order_from_hold`.
- `application_fee_amount = round(amount_minor_units × application_fee_bps / 10000)`.
- The fee is snapshotted on the order; changing the tenant rate does not rewrite it.

### REQ-112 — Seat availability

**Then** availability is derived, not stored:
- a seat is unavailable while an unreleased, unexpired `seat_holds` row exists, or while a `pending`/`paid` `order_seats` row claims it;
- `seat_availability` exposes only `(match_id, seat_id)` and no buyer identity.

**Acceptance**
- A released or expired hold makes the seat available on the next read.
- The mobile seat screen refetches every **3 s (current code)**.
- A seat claimed between two polls is flagged as a conflict on the next successful read.
- **Gap:** there is no stale indicator in the current tree. If “stale” is required, define the threshold (for example, no successful read for **5 s**) and the observable UI message; add the test with the implementation.
- No Realtime subscription is required; if Realtime is added later, this requirement must be replaced, not amended silently.

### REQ-113 — Seat hold

**When** a fan calls `create_hold(match_id, seat_ids[])`, **then** one hold group is created with `expires_at = now() + seat_hold_ttl_seconds` and every seat is claimed atomically.

**Acceptance**
- `1 ≤ seat_ids.length ≤ 8` **(current code)**; zero, duplicates or more than 8 return `22023`.
- A seat outside the match, already held, or already in a `pending`/`paid` order returns `23505`.
- A request within `kickoff_lock_minutes` of kickoff returns `P0001` (“sales closed”).
- Default TTL is `600 s` **(current code)**; the response returns the hold id and expiry.
- The API maps the database errors to stable HTTP codes (422/409/401/403).

### REQ-114 — Checkout session

**When** a fan calls `stripe-checkout` with `{ holdId }`, **then** the function creates one `pending` order from the hold and one Stripe Checkout Session on the club’s connected account, and returns `{ url, orderId, sessionId }`.

**Acceptance**
- The request body is exactly `{ holdId }`; an unknown/expired/foreign hold returns `404`/`409` without creating an order.
- The order amount is the sum of the hold’s `price_minor_units`; the fee is snapshotted.
- The session uses card-only payment methods, `success_url`/`cancel_url` deep links, and `expires_at = now + 30 min` **(current code)**.
- Stripe failure cancels the order and releases the hold; the client receives a stable error and no `url`.
- The function never holds a database transaction open across the Stripe HTTP call.

### REQ-115 — Payment webhook

**When** Stripe posts a signed event, **then** `stripe-webhook` verifies `Stripe-Signature` and processes it idempotently:
- `checkout.session.completed` → order `paid`, tickets `valid` with unique `qr_nonce`;
- `checkout.session.expired` → order `cancelled`, seats released;
- `checkout.session.async_payment_failed` → order `failed`, seats released;
- `charge.refunded` → refund ledger row and ticket handling per `REQ-117`.

**Acceptance**
- The function runs with `verify_jwt = false`; an unsigned/invalid signature returns `400`.
- Replaying the same event id does not create a second order, ticket or refund.
- A completed event for an unknown order is acknowledged and recorded, not retried forever.
- Ticket statuses are `valid | used | void`; there is no `HELD` or `EXPIRED` ticket status.
- A network/DB failure returns a non-2xx so Stripe retries.

### REQ-116 — Expiry

**When** `expire_pending_orders()` runs every minute, **then** every `pending` order whose `expires_at` (or `created_at + 15 min` fallback) has passed becomes `cancelled`, its holds are released, and its seats become available.

**Acceptance**
- A hold at TTL expiry is released independently of the order cron.
- A `paid` order is never expired.
- Running the job twice does not double-cancel or double-audit.
- The job does not create an `EXPIRED` ticket status.

### REQ-117 — Refund and cancellation (currently missing from the SRS)

**When** an administrator holding `refund_orders` invokes `refund-order` for a paid order, **then** Stripe is refunded on the club’s connected account, a `refunds` ledger row is written, the order becomes `refunded`, and each ticket becomes `void` (a used pass requires the explicit override).

**When** a fan cancels an unpaid pending order, **then** the order becomes `cancelled` and the seats are released.

**Acceptance**
- A duplicate refund request returns a stable conflict and does not double-refund.
- A refunded ticket can no longer be scanned (`void` → invalid).
- A used ticket is refundable only with the override; the override is audited.
- Refund failure leaves the order unchanged and returns a non-2xx.

### REQ-118 — Gate scan

**When** a member holding `operate_gate` scans a pass at an assigned, active gate, **then** `scan_ticket` writes one append-only `scan_events` row and, on success, sets the ticket to `used` with `used_at`.

**Acceptance**
- Denial results are exactly: `invalid` (not found, voided, fixture ended), `used` (already scanned), `wrong_match` (pass for another fixture), `wrong_zone` (different stand), and the gate-window reason (before `kickoff - 2h` or after `kickoff + 2h`).
- The same `idempotency_key` returns the original result with `replayed = true` and writes no second event.
- A caller without `operate_gate` receives `42501`; an inactive/unassigned gate is refused.
- The denial payload carries a stable code; the mobile screen maps each code to user-visible text.
- Concurrent scans of one ticket produce exactly one `used` result.

### REQ-119 — Ticket transfer (decision required)

The current codebase does **not** implement peer-to-peer transfer. The mobile legal copy states transfers happen only through the club.

Choose one and make the SRS match it:

**Option A — out of scope (recommended until implemented):** “Peer-to-peer ticket transfer is not available in this release. A fan who cannot attend must contact the club; the club may reissue through the admin surface.”

**Option B — in scope:** specify the recipient identity, whether acceptance is required, the price/refund rules, the ticket/QR rotation, the seller/recipient notifications, the audit row, and the failure cases (recipient already owns the seat, ticket used, kickoff passed, transfer after refund). Do not keep the current one-line RPC description.

### NFR-101 — Tenant isolation

**When** any query runs as an authenticated user, **then** it returns only rows whose `tenant_id` equals `current_tenant()`, except explicitly public catalogue reads.

**Acceptance**
- Cross-tenant select returns zero rows; cross-tenant insert/update returns `42501`.
- Composite `(id, tenant_id)` foreign keys reject a row that references another tenant.
- A token without `tenant_id` cannot read tenant-scoped tables.
- The pgTAP isolation suite proves each table, not just the sample.

### NFR-102 — Concurrency and double-sale prevention

**Then** for one seat, at most one of these can exist at a time:
`seat_holds` active row, `order_seats` row in a `pending`/`paid` order, or a non-void ticket.

**Acceptance**
- `seat_holds_active_seat_idx` is unique on `(tenant_id, seat_id) WHERE released_at IS NULL`.
- `order_seats(order_id, seat_id)` is unique.
- `tickets_one_live_seat_idx` is unique on `(match_id, seat_id) WHERE status <> 'void'`.
- A test with **100 concurrent** `create_hold` calls for the same seat yields exactly **1 success** and **99** `23505`/409 responses.
- No test asserts `uq_match_seat_active`, `uq_matches_active_kickoff`, `uq_active_staff_role` or `uq_venues_one_default`; those indexes do not exist.

### NFR-103 — Performance (targets need approval)

- Seat availability read: **p95 ≤ 500 ms** at **200 concurrent users** **(proposed)**.
- `create_hold`: **p95 ≤ 300 ms** at **100 concurrent users** **(proposed)**.
- Mobile seat screen: usable first render within **2 s** on a mid-tier Android device on 4G **(proposed)**.
- Seat polling interval **3 s (current code)**; the stale threshold is **not implemented** — set one only if the product requires it.
- Payload per match: at most **one zone’s** seats per request, not the whole stadium **(current UI behaviour)**.

### NFR-104 — Security

- Every user-facing Edge Function except `stripe-webhook` requires a valid JWT and returns `401` without one; `stripe-webhook` requires a valid Stripe signature.
- `service_role` and Stripe secrets exist only in Edge Function secrets; no client bundle contains them.
- Checkout is rate-limited to **10 requests/minute/user** **(current code uses this limit for the checkout surface)**; the 11th returns `429`.
- Suspended/deleted fans cannot sign in or refresh; existing access tokens expire within **1 hour** **(confirm current Supabase setting)**.
- Admin mutations write an audit row; `audit_logs` is append-only for clients.
- Stripe webhook events are idempotent and replay-safe.

### NFR-105 — QR integrity

- `tickets.qr_nonce` is `text not null unique`; there is no `qr_token` column.
- A ticket is created only after payment; unpaid holds have no ticket row.
- A refunded/voided ticket can no longer produce a successful scan.
- A used ticket scan returns `used`, never a second admission.

### NFR-106 — Localization and accessibility (currently missing)

- Supported UI languages: **Thai (default) and English** **(confirm)**; every user-visible string has both.
- Dates/times render in the tenant’s `timezone`; money renders in the tenant’s `currency` with minor-unit conversion.
- A missing translation falls back to English and logs one warning; it never renders a raw key.
- Touch targets are at least **44 × 44 pt**; text respects the OS font-scale setting up to **200%** without clipping **(proposed, WCAG 2.1 AA basis)**.

### NFR-107 — Retention and privacy (currently missing)

- Define retention for `audit_logs`, `scan_events`, `orders`, `tickets`, `refunds` and push tokens; state the deletion/anonymisation rule for each.
- Self-service account deletion voids valid tickets, deletes device tokens and seat holds, and scrubs profile fields; admin soft-delete retains purchase records.
- Export/erase of a tenant is audited and irreversible; tombstones are excluded from public reads.

### NFR-108 — Observability (currently missing)

- Every Edge Function returns a request id and logs one structured line per request.
- `/health` and `/metrics` exist and are token-guarded; a synthetic 5xx burst pages once, not once per error.
- Define the alert threshold, the paging channel and the on-call owner.

---

## 6. Recommended order of work

1. Decide the product model for the critical conflicts (C01–C15), especially transfer (C11) and Realtime (C12).
2. Replace §3–§6 with the `REQ-*`/`NFR-*` blocks above, keeping one requirement per testable statement.
3. Split architecture (§2) into `ARCHITECTURE.md`; link each requirement to its schema/RPC/function.
4. Add a glossary and a revision table.
5. Run `/reqtrace` to map every `REQ-*` to at least one test; treat any `REQ-*` with no test as an open gap.
6. Only then run `/testgen`; generating from the current SRS would encode the wrong system.
