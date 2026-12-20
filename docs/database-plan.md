# Initial database plan

The first backend is Supabase (PostgreSQL, Auth, Row Level Security and server-side Edge Functions). Phase 2 adds the initial `user_profiles` migration in `supabase/migrations/`; remaining tables below are planned for later phases. The browser must never be trusted to change wallet balances or approve rewards.

Phase 4 migration `20261220020000_phase4_coins_tasks_payouts.sql` adds the server-controlled coin ledger, wallets, daily check-ins, daily task rules/completions and payout requests. Phase 5 migration `20261220030000_phase5_admin_reviews.sql` replaces self-claimed task rewards with evidence submissions and admin approval, isolates full payout destinations from client-readable tables, restricts login-history creation to an Auth trigger, and records payout/task reviews in `admin_audit_logs`. Balance mutations are performed only inside `security definer` RPC functions. Wallet and ledger tables do not grant INSERT/UPDATE to authenticated users, and privileged review RPCs check `admin_users`.

## Core tables

| Table | Purpose | Important relationships / constraints |
| --- | --- | --- |
| `user_profiles` | User profile fields | `id` is the primary key and references `auth.users`; unique public user ID, referral code and mobile number |
| `wallets` | Balance projection for fast reads | One row per user; updated only by trusted server functions |
| `coin_transactions` | Immutable coin ledger | User, signed amount, type, status, idempotency key, source reference; unique idempotency key |
| `daily_checkins` | Check-in history | Unique `(user_id, checkin_date)` using server-derived date |
| `tasks` | Admin-published earning opportunities | Availability, instructions, reward, limits and expiry |
| `task_submissions` | User evidence and review state | References task and user; review actions are audited |
| `referrals` | Referral attribution and eligibility | Referrer/referred user; unique referred user; no self-referral |
| `rewards` | Funded redemption catalog | Active inventory, price, terms and funding state |
| `withdrawals` | Payout requests and review | User, reserved coins, masked destination, state and payment reference |
| `notifications` | In-app user messages | User-scoped read state |
| `admin_users` | Administrative roles | Auth user reference; role/permissions managed by trusted admins |
| `admin_settings` | Versioned reward and limit configuration | Admin-only writes with audit trail |
| `revenue_records` | Verified vs estimated business revenue | Distinct status/source; estimates never increase available reward budget |
| `expenses` | Operating and reward expenses | Amount, category, evidence and approval |
| `audit_logs` | Administrative and financial activity history | Actor, action, entity, timestamp and structured before/after details |

## Trust and transaction rules

1. Enable Row Level Security on every user-facing table. Users can read their own profile, ledger, submissions, withdrawals and notifications; they cannot write balances, ledger rows, reward status, payment state or admin configuration. Full payout account numbers stay in `payout_destinations`, which grants no client privileges and has no client-facing policy; the admin-only queue RPC is the only browser access path.
2. Keep the Supabase service-role key exclusively on trusted servers. Browser code uses only the public project URL and anon key with RLS enabled.
3. Perform coin grants, reservations and refunds in database transactions through narrowly scoped server functions. Lock the wallet row, validate available balance, write the ledger entry and update the balance projection atomically.
4. Require a unique idempotency key for every reward event. Validate check-in dates against server time and enforce the per-user daily unique constraint in the database.
5. On payout request, atomically reserve sufficient coins and create the request, storing only a masked number on the user-visible request row and the full destination separately. Release the reservation with a compensating ledger entry on rejection; finalize payment only after an authorized admin records a provider reference.
6. Only verified revenue can fund payouts or rewards. Estimated revenue is reported separately and is excluded from available budget calculations.
7. Record privileged changes in append-only `admin_audit_logs`. Restrict admin mutations to server-side authorization checks and explicit roles. Admins can read the audit trail; clients cannot insert, update or delete entries.
8. Never accept browser inserts into `login_history`; the Phase 5 Auth trigger records the trusted `auth.users.last_sign_in_at` timestamp. Legacy rows remain unverified and are not displayed as verified sessions.
8. Apply server-side validation and rate limits to registration, check-ins, task submissions, referrals and withdrawal requests. Minimize retention of payment destinations; never collect payment PINs or OTPs.

## Indexes to add with migrations

- `coin_transactions (user_id, created_at desc)`
- `daily_task_completions (status, created_at desc)` and unique active `(user_id, task_key, task_date)`
- `withdrawals (user_id, created_at desc)` and `(status, created_at)`
- `notifications (user_id, read_at, created_at desc)`
- `referrals (referrer_user_id, created_at desc)` and unique `referred_user_id`
- `revenue_records (status, received_at)` and `admin_audit_logs (created_at desc)`

## Backup and recovery

Use the selected backend's managed backups and point-in-time recovery plan appropriate to the production tier. Define retention, recovery objectives, and a periodic restore drill before handling real balances. Export schema migrations and keep all schema changes under version control.
