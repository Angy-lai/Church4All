-- =============================================================================
-- Church4All Zimbabwe — Supabase PostgreSQL Schema & Strict Admin RLS
-- =============================================================================
-- Hardened per Supabase security & RLS best practices:
-- 1. Unexposed `private` schema for SECURITY DEFINER RLS helper (`private.is_admin()`).
-- 2. Explicit `SET search_path = ''` on all functions.
-- 3. `(select auth.uid())` and `(select private.is_admin())` for initPlan caching.
-- 4. Explicit per-command RLS policies (SELECT, INSERT, UPDATE, DELETE) with
--    both USING and WITH CHECK, scoped `TO authenticated`.
-- 5. Zero table privileges for `anon` / `public`. Public RSVPs enter strictly
--    through the validated serverless `/api/rsvp` endpoint via `service_role`.

create extension if not exists pgcrypto;

-- Private non-exposed schema for internal security helpers
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 1. Admin Users Allowlist
-- -----------------------------------------------------------------------------
create table if not exists public.admin_users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text,
  role text not null default 'admin' check (role in ('admin')),
  created_at timestamptz not null default now()
);

-- Security-definer helper in non-exposed `private` schema
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1
      from public.admin_users
      where id = (select auth.uid())
        and role = 'admin'
    );
$$;

revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Shared updated_at Trigger
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Church Members & Birthdays Directory
--    Stores both manually entered church records and website visitors/RSVPs.
-- -----------------------------------------------------------------------------
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(trim(full_name)) >= 2),
  date_of_birth date,
  phone text not null check (char_length(trim(phone)) >= 5),
  email text,
  city_area text,
  department text not null default 'General',
  membership_status text not null default 'member'
    check (membership_status in ('visitor', 'member', 'volunteer', 'leader')),
  referral_source text,
  notes text,
  source text not null default 'manual'
    check (source in ('website_rsvp', 'manual')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_members_dob on public.members (date_of_birth);
create index if not exists idx_members_phone on public.members (phone);
create index if not exists idx_members_status on public.members (membership_status);
create index if not exists idx_members_created_by on public.members (created_by);

drop trigger if exists trg_members_updated_at on public.members;
create trigger trg_members_updated_at
  before update on public.members
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Website RSVPs / Plan Your Visit Submissions
-- -----------------------------------------------------------------------------
create table if not exists public.rsvps (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.members(id) on delete set null,
  full_name text not null check (char_length(trim(full_name)) >= 2),
  date_of_birth date,
  city_area text,
  phone text not null check (char_length(trim(phone)) >= 5),
  email text,
  referral_source text,
  service_choice text not null
    check (service_choice in ('service', 'rsvp', 'volunteer', 'other')),
  notes text,
  status text not null default 'new'
    check (status in ('new', 'contacted', 'attended', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_rsvps_status_created on public.rsvps (status, created_at desc);
create index if not exists idx_rsvps_member_id on public.rsvps (member_id);

drop trigger if exists trg_rsvps_updated_at on public.rsvps;
create trigger trg_rsvps_updated_at
  before update on public.rsvps
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4b. Event Registrations Submissions
-- -----------------------------------------------------------------------------
create table if not exists public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.members(id) on delete set null,
  event_name text not null check (char_length(trim(event_name)) >= 2),
  full_name text not null check (char_length(trim(full_name)) >= 2),
  date_of_birth date,
  city_area text,
  phone text not null check (char_length(trim(phone)) >= 5),
  email text,
  referral_source text,
  notes text,
  status text not null default 'new'
    check (status in ('new', 'contacted', 'attended', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_event_reg_event_created
  on public.event_registrations (event_name, created_at desc);
create index if not exists idx_event_reg_status_created
  on public.event_registrations (status, created_at desc);
create index if not exists idx_event_reg_member_id
  on public.event_registrations (member_id);

drop trigger if exists trg_event_registrations_updated_at on public.event_registrations;
create trigger trg_event_registrations_updated_at
  before update on public.event_registrations
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Birthday Notifications Log (In-App Bell + Email Digest Deduplication)
-- -----------------------------------------------------------------------------
create table if not exists public.birthday_notifications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  birthday_year integer not null,
  birthday_date date not null,
  reminder_type text not null check (reminder_type in ('today', 'upcoming_7d')),
  channel text not null default 'in_app' check (channel in ('in_app', 'email', 'both')),
  email_sent boolean not null default false,
  email_error text,
  is_read boolean not null default false,
  notified_at timestamptz not null default now(),
  constraint uq_birthday_notification unique (member_id, birthday_year, reminder_type)
);

create index if not exists idx_bday_notif_unread
  on public.birthday_notifications (is_read, notified_at desc);

-- -----------------------------------------------------------------------------
-- 6. Strict Row Level Security (Admin-Only Database Access)
-- -----------------------------------------------------------------------------
alter table public.admin_users enable row level security;
alter table public.members enable row level security;
alter table public.rsvps enable row level security;
alter table public.event_registrations enable row level security;
alter table public.birthday_notifications enable row level security;

-- Revoke all public/anonymous access to every table
revoke all on public.admin_users from anon, public;
revoke all on public.members from anon, public;
revoke all on public.rsvps from anon, public;
revoke all on public.event_registrations from anon, public;
revoke all on public.birthday_notifications from anon, public;

grant select on public.admin_users to authenticated;
grant select, insert, update, delete on public.admin_users to service_role;
grant select, insert, update, delete on public.members to authenticated, service_role;
grant select, insert, update, delete on public.rsvps to authenticated, service_role;
grant select, insert, update, delete on public.event_registrations to authenticated, service_role;
grant select, insert, update, delete on public.birthday_notifications to authenticated, service_role;

-- Admin Users Policies
drop policy if exists "Admins can view own admin record" on public.admin_users;
create policy "Admins can view own admin record"
  on public.admin_users for select
  to authenticated
  using (id = (select auth.uid()) and (select private.is_admin()));

-- Members Policies
drop policy if exists "Admins have full access to members" on public.members;
drop policy if exists "Admins can select members" on public.members;
drop policy if exists "Admins can insert members" on public.members;
drop policy if exists "Admins can update members" on public.members;
drop policy if exists "Admins can delete members" on public.members;

create policy "Admins can select members"
  on public.members for select
  to authenticated
  using ((select private.is_admin()));

create policy "Admins can insert members"
  on public.members for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "Admins can update members"
  on public.members for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins can delete members"
  on public.members for delete
  to authenticated
  using ((select private.is_admin()));

-- RSVPs Policies
drop policy if exists "Admins have full access to rsvps" on public.rsvps;
drop policy if exists "Admins can select rsvps" on public.rsvps;
drop policy if exists "Admins can insert rsvps" on public.rsvps;
drop policy if exists "Admins can update rsvps" on public.rsvps;
drop policy if exists "Admins can delete rsvps" on public.rsvps;

create policy "Admins can select rsvps"
  on public.rsvps for select
  to authenticated
  using ((select private.is_admin()));

create policy "Admins can insert rsvps"
  on public.rsvps for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "Admins can update rsvps"
  on public.rsvps for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins can delete rsvps"
  on public.rsvps for delete
  to authenticated
  using ((select private.is_admin()));

-- Event Registrations Policies
drop policy if exists "Admins can select event registrations" on public.event_registrations;
drop policy if exists "Admins can insert event registrations" on public.event_registrations;
drop policy if exists "Admins can update event registrations" on public.event_registrations;
drop policy if exists "Admins can delete event registrations" on public.event_registrations;

create policy "Admins can select event registrations"
  on public.event_registrations for select
  to authenticated
  using ((select private.is_admin()));

create policy "Admins can insert event registrations"
  on public.event_registrations for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "Admins can update event registrations"
  on public.event_registrations for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins can delete event registrations"
  on public.event_registrations for delete
  to authenticated
  using ((select private.is_admin()));

-- Birthday Notifications Policies
drop policy if exists "Admins have full access to birthday notifications" on public.birthday_notifications;
drop policy if exists "Admins can select birthday notifications" on public.birthday_notifications;
drop policy if exists "Admins can insert birthday notifications" on public.birthday_notifications;
drop policy if exists "Admins can update birthday notifications" on public.birthday_notifications;
drop policy if exists "Admins can delete birthday notifications" on public.birthday_notifications;

create policy "Admins can select birthday notifications"
  on public.birthday_notifications for select
  to authenticated
  using ((select private.is_admin()));

create policy "Admins can insert birthday notifications"
  on public.birthday_notifications for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "Admins can update birthday notifications"
  on public.birthday_notifications for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins can delete birthday notifications"
  on public.birthday_notifications for delete
  to authenticated
  using ((select private.is_admin()));
