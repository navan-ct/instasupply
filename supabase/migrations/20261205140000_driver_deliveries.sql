-- Driver features: availability, delivery steps, push tokens and push triggers (PLAN.md Section 5).
--
-- Drivers never write deliveries or profiles directly. They change their availability only through
-- set_online() and the delivery status only through advance_delivery(), which check every rule in
-- one transaction. Each refusal carries its own code in the error hint, so the app can show a
-- specific message (PLAN.md Section 6).

-------------------------------------------------------------------------------
-- Shared check: the caller is a verified driver
-------------------------------------------------------------------------------

create function private.require_driver()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.user_role := private.verified_role();
begin
  if v_role is null then
    raise exception 'A verified session is required.'
      using errcode = 'P0001', hint = 'not_verified';
  end if;
  if v_role <> 'driver' then
    raise exception 'Only drivers can do this.'
      using errcode = 'P0001', hint = 'wrong_role';
  end if;
  return auth.uid();
end;
$$;

revoke all on function private.require_driver() from public, anon;
grant execute on function private.require_driver() to authenticated;

-------------------------------------------------------------------------------
-- set_online(): the driver's Online/Offline switch (PLAN.md Section 5.1)
-------------------------------------------------------------------------------

-- Going online assigns waiting deliveries, oldest first. Going offline is refused while the
-- driver has a delivery that is assigned or picked up. Returns the new availability.
create function public.set_online(online boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_driver_id uuid := private.require_driver();
  v_delivery_id uuid;
begin
  if online is null then
    raise exception 'online must be true or false.'
      using errcode = 'P0001', hint = 'invalid_request';
  end if;

  -- The same lock as assign_delivery(), so a delivery cannot be assigned to a driver at the
  -- moment they go offline.
  perform pg_advisory_xact_lock(hashtext('instasupply.assign_delivery'));

  if not online then
    if exists (
      select 1 from public.deliveries d
      where d.driver_id = v_driver_id and d.status in ('assigned', 'picked_up')
    ) then
      raise exception 'The driver has an active delivery.'
        using errcode = 'P0001', hint = 'active_delivery';
    end if;
    update public.profiles set is_online = false where id = v_driver_id;
    return false;
  end if;

  update public.profiles set is_online = true where id = v_driver_id;

  for v_delivery_id in
    select d.id from public.deliveries d where d.status = 'unassigned' order by d.created_at, d.id
  loop
    perform public.assign_delivery(v_delivery_id);
  end loop;

  return true;
end;
$$;

revoke all on function public.set_online(boolean) from public, anon;
grant execute on function public.set_online(boolean) to authenticated;

-------------------------------------------------------------------------------
-- advance_delivery(): picked up, then delivered (PLAN.md Section 5.2)
-------------------------------------------------------------------------------

-- Allows only assigned -> picked_up and picked_up -> delivered, only for the caller's own
-- deliveries. The update is conditional on the current status, so a customer cancelling at the
-- same moment as a pickup wins or loses cleanly (PLAN.md Section 4.3).
--
-- Refusals (error hint):
--   invalid_status   the requested status is not picked_up or delivered
--   not_found        no such delivery for this driver
--   cancelled        the customer cancelled the order
--   status_changed   the delivery is no longer in the expected status
create function public.advance_delivery(p_delivery_id uuid, p_status public.delivery_status)
returns public.deliveries
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_driver_id uuid := private.require_driver();
  v_from public.delivery_status;
  v_delivery public.deliveries%rowtype;
begin
  v_from := case p_status
    when 'picked_up' then 'assigned'::public.delivery_status
    when 'delivered' then 'picked_up'::public.delivery_status
  end;
  if v_from is null or p_delivery_id is null then
    raise exception 'Deliveries can only be marked as picked up or delivered.'
      using errcode = 'P0001', hint = 'invalid_status';
  end if;

  update public.deliveries
  set status = p_status,
      picked_up_at = case when p_status = 'picked_up' then now() else picked_up_at end,
      delivered_at = case when p_status = 'delivered' then now() else delivered_at end
  where id = p_delivery_id
    and driver_id = v_driver_id
    and status = v_from
  returning * into v_delivery;

  if found then
    return v_delivery;
  end if;

  select * into v_delivery from public.deliveries d where d.id = p_delivery_id and d.driver_id = v_driver_id;
  if not found then
    raise exception 'No such delivery for this driver.'
      using errcode = 'P0001', hint = 'not_found';
  end if;
  if v_delivery.status = 'cancelled' then
    raise exception 'The customer cancelled this order.'
      using errcode = 'P0001', hint = 'cancelled';
  end if;
  raise exception 'The delivery is %, not %.', v_delivery.status, v_from
    using errcode = 'P0001', hint = 'status_changed';
end;
$$;

revoke all on function public.advance_delivery(uuid, public.delivery_status) from public, anon;
grant execute on function public.advance_delivery(uuid, public.delivery_status) to authenticated;

-------------------------------------------------------------------------------
-- Driver locations: allow upserts of the driver's own row
-------------------------------------------------------------------------------

-- The app writes its position with an upsert, which also sets driver_id. The policies on
-- driver_locations still require driver_id to be the caller and the caller to carry an order.
grant update (driver_id) on public.driver_locations to authenticated;

-------------------------------------------------------------------------------
-- Push tokens (PLAN.md Section 5.3)
-------------------------------------------------------------------------------

-- The FCM token of each Android device a driver is signed in on. A device belongs to the driver
-- who signed in on it last.
create table public.push_tokens (
  token text primary key check (char_length(token) between 1 and 4096),
  driver_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null default 'android' check (platform = 'android'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_tokens_driver_idx on public.push_tokens (driver_id);

create trigger push_tokens_touch before update on public.push_tokens
  for each row execute function private.touch_updated_at();

alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;
grant select on public.push_tokens to authenticated;

create policy "Drivers read their own push tokens"
  on public.push_tokens for select to authenticated
  using ((select private.verified_role()) = 'driver' and driver_id = (select auth.uid()));

-- Adds or moves a token to the calling driver. Customers cannot add tokens.
create function public.register_push_token(p_token text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_driver_id uuid := private.require_driver();
begin
  if p_token is null or char_length(p_token) not between 1 and 4096 then
    raise exception 'Invalid push token.'
      using errcode = 'P0001', hint = 'invalid_request';
  end if;
  insert into public.push_tokens (token, driver_id)
  values (p_token, v_driver_id)
  on conflict (token) do update set driver_id = excluded.driver_id;
end;
$$;

revoke all on function public.register_push_token(text) from public, anon;
grant execute on function public.register_push_token(text) to authenticated;

-- Removes one of the caller's own tokens, for example at sign-out.
create function public.unregister_push_token(p_token text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_driver_id uuid := private.require_driver();
begin
  delete from public.push_tokens where token = p_token and driver_id = v_driver_id;
end;
$$;

revoke all on function public.unregister_push_token(text) from public, anon;
grant execute on function public.unregister_push_token(text) to authenticated;

-------------------------------------------------------------------------------
-- Push trigger: a delivery is assigned to a driver, or an assigned delivery is cancelled
-------------------------------------------------------------------------------

-- Calls the send-push Edge Function through pg_net. pg_net sends the request only after the
-- transaction commits, so no notification is sent for a change that was rolled back. The URL and
-- the shared secret are the ones pg_cron uses for expire-orders (see 20261205090100).
create function private.push_delivery_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event text;
  v_url text;
  v_secret text;
begin
  if new.driver_id is null then
    return new;
  end if;

  if new.status = 'assigned'
     and (old.status is distinct from 'assigned' or old.driver_id is distinct from new.driver_id) then
    v_event := 'assigned';
  elsif new.status = 'cancelled' and old.status = 'assigned' then
    v_event := 'cancelled';
  else
    return new;
  end if;

  -- A notification must never stop the change itself, for example the confirmation of a payment.
  begin
    select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret';
    if v_url is null or v_secret is null then
      raise log 'Push not sent for delivery %: project_url or cron_secret is missing from Vault.', new.id;
      return new;
    end if;

    perform net.http_post(
      url := v_url || '/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
      body := jsonb_build_object('delivery_id', new.id, 'event', v_event),
      timeout_milliseconds := 10000
    );
  exception when others then
    raise log 'Push not sent for delivery %: %', new.id, sqlerrm;
  end;

  return new;
end;
$$;

revoke all on function private.push_delivery_change() from public, anon, authenticated;

create trigger deliveries_push
  after update of status, driver_id on public.deliveries
  for each row execute function private.push_delivery_change();
