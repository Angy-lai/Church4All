# Church4All Zimbabwe — Serverless Backend & Admin Portal

This project adds a free, serverless backend powered by **Supabase** (PostgreSQL + Authentication + Row Level Security) that deploys directly to **Vercel** or **Netlify**, plus an **Admin Portal** (`admin.html`) for managing church records and receiving **birthday notifications**.

---

## Architecture Overview

- **Database & Access Control (`supabase/schema.sql`)**:
  - `public.admin_users`: Allowlist of authorized admin accounts linked to `auth.users`.
  - `public.members`: Central directory of church members, visitors, volunteers, and leaders (supports both website RSVPs and manual records added by the admin).
  - `public.rsvps`: Website submissions from `join.html`.
  - `public.event_registrations`: Event registration submissions from `event-register.html`.
  - `public.birthday_notifications`: Deduplicated daily/7-day birthday alert log (in-app notifications + email status).
  - **Strict Row Level Security (RLS)**: Public/anonymous users have **zero read/write access** to any database table. Only verified admin users can access records.
- **Serverless API (`api/` for Vercel, `netlify/functions/` for Netlify, shared logic in `backend/`)**:
  - `POST /api/rsvp`: Public endpoint for `join.html` form submissions (validates inputs and saves via server-side service role).
  - `POST /api/event-register`: Public endpoint for `event-register.html` submissions (saves to `event_registrations` and syncs the registrant into `members`).
  - `GET / POST /api/auth`: Admin login & session verification (checks Supabase Auth + `admin_users`).
  - `GET / POST / PATCH / DELETE /api/members`: Admin-only member directory CRUD, search/month filtering, and CSV export.
  - `GET / PATCH / DELETE /api/rsvps`: Admin-only RSVP management.
  - `GET / PATCH / DELETE /api/event-registrations`: Admin-only event registration management, filtering, and CSV export.
  - `GET / POST / PATCH /api/birthdays`: Admin-only birthday dashboard, notification bell feed, and manual alert trigger.
  - `GET / POST /api/cron-birthdays`: Automated daily cron job (`06:00 UTC` / `08:00 Harare CAT`) that records birthday alerts and sends email digests.
- **Admin Portal (`admin.html`)**:
  - Protected login screen, KPI summary, **Today's Birthdays** spotlight with 1-click **WhatsApp Birthday Wish** links, upcoming birthday calendar, notification log, optional browser desktop alerts, manual **Add/Edit/Delete Member** forms, CSV export, and RSVP follow-up tracking.

---

## 1. Set Up Supabase (Free Tier)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase Dashboard, paste the contents of `supabase/schema.sql`, and click **Run**.
3. Create the admin account:
   - Go to **Authentication → Users → Add User → Create new user** and enter the admin's email and password (check **Auto Confirm User**).
4. Grant admin access in **SQL Editor** (replace the email with the one you just created):
   ```sql
   insert into public.admin_users (id, email, full_name, role)
   select id, email, 'Church Admin', 'admin'
   from auth.users
   where email = 'admin@church4all.org'
   on conflict (id) do update set role = 'admin';
   ```
5. Copy your project keys from **Project Settings → API**:
   - `SUPABASE_URL` (Project URL)
   - `SUPABASE_ANON_KEY` (`anon` `public` key)
   - `SUPABASE_SERVICE_ROLE_KEY` (`service_role` `secret` key — keep this server-side only!)

---

## 2. Optional: Free Daily Birthday Email Alerts (Resend)

The Admin Portal always shows **in-app** and **browser** birthday notifications automatically. To also receive **daily birthday reminder emails**:

1. Create a free account at [resend.com](https://resend.com) (3,000 emails/month free).
2. Create an API key (`RESEND_API_KEY`).
3. Set `ADMIN_NOTIFICATION_EMAIL` to the admin's email address.
   - Note: With Resend's default `onboarding@resend.dev` sender (`EMAIL_FROM`), Resend only delivers to the email address you used to sign up on Resend unless you verify your own domain.

---

## 3. Deploy for Free on Vercel OR Netlify

### Environment Variables (Set in Vercel or Netlify Dashboard)

| Variable | Required | Description |
| --- | --- | --- |
| `SUPABASE_URL` | Yes | Your Supabase Project URL |
| `SUPABASE_ANON_KEY` | Yes | Your Supabase `anon` key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Your Supabase `service_role` key |
| `CRON_SECRET` | Recommended | Random secret string to protect `/api/cron-birthdays` |
| `RESEND_API_KEY` | Optional | Resend API key for birthday emails |
| `EMAIL_FROM` | Optional | Sender address, e.g. `Church4All Zimbabwe <onboarding@resend.dev>` |
| `ADMIN_NOTIFICATION_EMAIL` | Optional | Admin email(s) for birthday digests (defaults to `admin_users` emails) |
| `CHURCH_TIMEZONE` | Optional | Defaults to `Africa/Harare` |

### Option A: Deploy to Vercel (Free Hobby Plan)
1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the repository at [vercel.com/new](https://vercel.com/new) (Framework Preset: **Other** / static + `/api` functions).
3. Add the environment variables above in **Project Settings → Environment Variables**.
4. Deploy! `vercel.json` automatically configures `/api/*` serverless functions and a daily cron job at `0 6 * * *` (8:00 AM CAT).

### Option B: Deploy to Netlify (Free Starter Plan)
1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the repository at [app.netlify.com](https://app.netlify.com).
3. Add the environment variables above in **Site Configuration → Environment Variables**.
4. Deploy! `netlify.toml` automatically routes `/api/*` to `netlify/functions/*` and schedules `cron-birthdays` daily at `0 6 * * *`.

---

## 4. Using the Admin Portal

- Visit `/admin.html` (also linked in the website footer as **Admin Portal ↗**).
- Sign in with the admin email and password configured in Supabase.
- Use **+ Add Member Record** to manually add church members and their dates of birth.
- Any visitor who fills out `join.html` (**Plan Your Visit**) is automatically saved to both `rsvps` and `members` so their birthday is tracked too.
