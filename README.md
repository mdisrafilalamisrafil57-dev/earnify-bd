# EARNIFY BD

Bengali-first responsive rewards platform. Phase 1 provides the public homepage and design system. Phase 2 adds Supabase email authentication, email verification, password recovery and a profile migration. Phase 3 adds a signed-in dashboard and account settings. Phase 4 adds server-controlled E-Coins, daily check-ins, tasks and manual payout requests. Phase 5 adds admin-reviewed task proofs, restricted payout destinations, payout/task review queues, trusted login history and an audit log. Ads, referral rewards and funded reward redemption are not implemented yet.

## Project structure

```text
earnify-bd/
├── index.html
├── styles.css
├── app.js
├── supabase-config.js
├── supabase/
│   └── migrations/
│       ├── 20261220000000_user_profiles.sql
│       ├── 20261220010000_phase3_dashboard.sql
│       ├── 20261220020000_phase4_coins_tasks_payouts.sql
│       └── 20261220030000_phase5_admin_reviews.sql
├── docs/
│   └── database-plan.md
└── README.md
```

## Configure Supabase

1. Create a Supabase project and open **Project Settings → API**.
2. In `supabase-config.js`, set `supabaseUrl` to the project URL and `supabaseAnonKey` to the project's **publishable/anon key**. These browser values are public by design; never put a `service_role` or secret key in this file.
3. In the Supabase SQL Editor, run `supabase/migrations/20261220000000_user_profiles.sql`.
4. Run `supabase/migrations/20261220010000_phase3_dashboard.sql` for the Phase 3 dashboard tables and profile settings.
5. Run `supabase/migrations/20261220020000_phase4_coins_tasks_payouts.sql` to create wallets, immutable ledger tables, check-in/task rules and payout functions.
6. Run `supabase/migrations/20261220030000_phase5_admin_reviews.sql` to disable self-claim task rewards, add task/payout review RPCs, restrict payout destinations and enable trusted login history.
7. In the SQL Editor, assign the intended reviewer account an existing Auth user ID, for example: `insert into public.admin_users (user_id, role) values ('<auth-user-uuid>', 'super_admin');`. Only do this as the project owner; never grant admin roles from the browser.
8. In **Authentication → Providers → Email**, enable email/password sign-in and require email confirmation.
9. In **Authentication → URL Configuration**, set the local Site URL to `http://localhost:8000` and add it to the allowed redirect URLs. Add the final production origin before deployment.
10. Configure a production SMTP provider before public launch; the default email service is rate limited.
11. Serve the project over HTTP (not `file://`):

   ```sh
   python3 -m http.server 8000
   ```

   Visit `http://localhost:8000`.

The app validates registration inputs, signs up and signs in with Supabase Auth, requires a verified email before login, sends password-reset emails, and reads/updates only the signed-in user's profile. With blank Supabase settings, account actions clearly report that setup is required and do not save or transmit form data.

The optional referral code is carried as signup metadata only; it is not validated, attributed or rewarded until the referral phase is implemented.

## Database and security

- The migration creates `user_profiles`; an Auth database trigger creates each profile on signup.
- Row Level Security restricts profile reads/updates to `auth.uid()`. Column grants prevent clients from changing generated IDs or referral codes.
- User profile updates are limited to full name, Bangladesh mobile number, language, notification preference, privacy preference and profile picture URL.
- Login history is read-only to clients; an Auth database trigger records sign-in timestamps and marks only those rows verified. Older client-created rows are hidden from the dashboard.
- Wallet balances are never granted through table INSERT/UPDATE permissions. Use `daily_checkin`, `submit_daily_task`, `review_daily_task`, `request_payout`, and `review_payout` RPCs. Task submissions earn nothing until admin approval.
- Payout history stores only a masked number in the user-visible request table. The full 11-digit destination is isolated in `payout_destinations` with no client table grants; only an admin-checked queue RPC returns it. PINs and OTPs are never collected.
- Payout status is `Pending`, `Paid`, or `Rejected`. Rejected requests restore reserved coins, and payout/task reviews write append-only admin audit entries.
- Review [`docs/database-plan.md`](docs/database-plan.md) for the later-phase data model and ledger/security rules.

## Phase 2 verification

After configuring a Supabase project:

1. Register with a valid name, unused Bangladesh mobile number, email and password.
2. Confirm no authenticated session is granted before email verification; follow the email link and sign in.
3. Confirm the account panel shows the authenticated email, generated user ID and profile values.
4. Update the profile, reload and verify that the values persist.
5. Request a password reset, follow the link and set a new password.
6. Sign out; verify the profile is no longer available and another user's profile cannot be read or changed.
7. In Supabase, verify a profile row was created by the trigger and RLS is enabled.

Full auth-flow testing requires project credentials, a reachable Supabase project and configured email delivery. No provider is connected by default.
