create table public.user_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  public_id text not null unique default (
    'EBD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
  ),
  referral_code text not null unique default (
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  ),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 100),
  mobile_number text not null unique
    check (mobile_number ~ '^01[3-9][0-9]{8}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_profiles enable row level security;

revoke all on table public.user_profiles from public, anon, authenticated;
grant select on table public.user_profiles to authenticated;
grant update (full_name, mobile_number) on table public.user_profiles to authenticated;

create policy "Users can read their own profile"
  on public.user_profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.user_profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create or replace function public.set_user_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger set_user_profile_updated_at
  before update on public.user_profiles
  for each row
  execute function public.set_user_profile_updated_at();

create or replace function public.create_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_profiles (id, full_name, mobile_number)
  values (
    new.id,
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'mobile_number'), '')
  );
  return new;
end;
$$;

revoke all on function public.create_user_profile() from public, anon, authenticated;

create trigger create_profile_after_signup
  after insert on auth.users
  for each row
  execute function public.create_user_profile();
