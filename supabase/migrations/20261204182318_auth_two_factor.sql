-- Sign-in with two steps: email and password, then a phone code (PLAN.md Section 2).
--
-- 1. The password step creates a first session. With it, the app calls begin_second_factor(),
--    which records a challenge that expires after 5 minutes.
-- 2. The phone code step creates a second session. Before Supabase issues its token,
--    custom_access_token_hook() uses up the challenge, records the session as verified and adds
--    the claims `two_factor: true` and `user_role`.
-- 3. Every policy and every function the app can call (except begin_second_factor) requires a
--    verified session, so a password alone or a phone code alone gives no access to any data.

-- Internal objects live in a schema that the Data API does not expose.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-------------------------------------------------------------------------------
-- Profiles
-------------------------------------------------------------------------------

create type public.user_role as enum ('customer', 'driver');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null,
  first_name text not null check (char_length(first_name) between 1 and 50),
  last_name text not null check (char_length(last_name) between 1 and 50),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  -- Drivers only. Changed only through set_online() (added with the driver features).
  is_online boolean not null default false,
  created_at timestamptz not null default now(),
  constraint profiles_online_only_for_drivers check (role = 'driver' or not is_online)
);

comment on table public.profiles is
  'One row per user. Written only by the backend (seed script). Users read their own row.';

alter table public.profiles enable row level security;

-------------------------------------------------------------------------------
-- Challenges and verified sessions (private)
-------------------------------------------------------------------------------

create table private.auth_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The password-only session that created the challenge.
  password_session_id uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  constraint auth_challenges_expiry_after_creation check (expires_at > created_at)
);

create index auth_challenges_user_open_idx
  on private.auth_challenges (user_id, created_at desc)
  where used_at is null;

create table private.two_factor_sessions (
  -- Deleting the session (sign-out, expiry) removes the row, which ends data access at once.
  session_id uuid primary key references auth.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  challenge_id uuid not null unique references private.auth_challenges (id) on delete cascade,
  verified_at timestamptz not null default now()
);

alter table private.auth_challenges enable row level security;
alter table private.two_factor_sessions enable row level security;
revoke all on private.auth_challenges, private.two_factor_sessions from public, anon, authenticated;

-------------------------------------------------------------------------------
-- is_verified(): true only for a session that completed both steps
-------------------------------------------------------------------------------

-- Checks the signed claim and also that the session is still recorded as verified, so a session
-- that was signed out loses access immediately, not only when its token expires.
create function private.is_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'two_factor')::boolean, false)
    and exists (
      select 1
      from private.two_factor_sessions s
      where s.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
        and s.user_id = auth.uid()
    );
$$;

revoke all on function private.is_verified() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_verified() to authenticated;

-------------------------------------------------------------------------------
-- Access to profiles
-------------------------------------------------------------------------------

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;

create policy "Verified users read their own profile"
  on public.profiles
  for select
  to authenticated
  using ((select private.is_verified()) and id = (select auth.uid()));

-------------------------------------------------------------------------------
-- begin_second_factor(): called with the password-only session
-------------------------------------------------------------------------------

-- Returns the time by which the phone code must be verified.
create function public.begin_second_factor()
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_session_id uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  v_expires_at timestamptz := now() + interval '5 minutes';
begin
  if v_user_id is null or v_session_id is null then
    raise exception 'A signed-in session is required.'
      using errcode = 'P0001', hint = 'not_authenticated';
  end if;

  -- The session must come from a password sign-in made a moment ago.
  if not exists (
    select 1
    from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) as amr(entry)
    where amr.entry ->> 'method' = 'password'
      and (amr.entry ->> 'timestamp')::bigint >= extract(epoch from now())::bigint - 120
  ) then
    raise exception 'A recent password sign-in is required.'
      using errcode = 'P0001', hint = 'password_sign_in_required';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'This account has no profile.'
      using errcode = 'P0001', hint = 'profile_missing';
  end if;

  -- Only the newest challenge can be used.
  delete from private.auth_challenges c
  where c.user_id = v_user_id
    and c.used_at is null;

  insert into private.auth_challenges (user_id, password_session_id, expires_at)
  values (v_user_id, v_session_id, v_expires_at);

  return v_expires_at;
end;
$$;

revoke all on function public.begin_second_factor() from public, anon;
grant execute on function public.begin_second_factor() to authenticated;

-------------------------------------------------------------------------------
-- custom_access_token_hook(): runs before Supabase issues any access token
-------------------------------------------------------------------------------

create function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (event ->> 'user_id')::uuid;
  v_method text := event ->> 'authentication_method';
  v_claims jsonb := coalesce(event -> 'claims', '{}'::jsonb);
  v_session_id uuid := nullif(v_claims ->> 'session_id', '')::uuid;
  v_role public.user_role;
  v_challenge_id uuid;
  v_verified boolean := false;
begin
  -- Never trust claims that arrive with the event.
  v_claims := v_claims - 'two_factor' - 'user_role';

  if v_user_id is null or v_session_id is null then
    return jsonb_build_object('claims', v_claims);
  end if;

  select p.role into v_role from public.profiles p where p.id = v_user_id;
  if v_role is null then
    return jsonb_build_object('claims', v_claims);
  end if;

  -- A session that is already verified keeps its claims when its token is refreshed.
  v_verified := exists (
    select 1
    from private.two_factor_sessions s
    where s.session_id = v_session_id
      and s.user_id = v_user_id
  );

  -- A new phone-code sign-in uses up the user's open challenge.
  if not v_verified and v_method = 'otp' then
    select c.id into v_challenge_id
    from private.auth_challenges c
    where c.user_id = v_user_id
      and c.used_at is null
      and c.expires_at > now()
      and c.password_session_id <> v_session_id
    order by c.created_at desc
    limit 1
    for update;

    if v_challenge_id is not null then
      update private.auth_challenges
      set used_at = now()
      where id = v_challenge_id;

      insert into private.two_factor_sessions (session_id, user_id, challenge_id)
      values (v_session_id, v_user_id, v_challenge_id);

      v_verified := true;
    end if;
  end if;

  if v_verified then
    v_claims := v_claims
      || jsonb_build_object('two_factor', true, 'user_role', v_role::text);
  end if;

  return jsonb_build_object('claims', v_claims);
end;
$$;

revoke all on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;

-------------------------------------------------------------------------------
-- send_email_hook(): the app sends no auth email
-------------------------------------------------------------------------------

-- Replaces Supabase's email sending with nothing. The app has no sign-up, email confirmation or
-- password reset, and email OTP or magic links must not stand in for the phone code.
create function public.send_email_hook(event jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select '{}'::jsonb;
$$;

revoke all on function public.send_email_hook(jsonb) from public, anon, authenticated;
grant execute on function public.send_email_hook(jsonb) to supabase_auth_admin;
