-- =====================================================================
-- Velvet v2: richer profiles, location & distance, private album,
-- notifications, profile views, "available now", DM privacy, admin stats.
-- Additive only: nothing from v1 is dropped.
-- =====================================================================

-- ---------- PROFILE DETAILS ----------
alter table public.vl_profiles
  add column if not exists pronouns text not null default '' check (char_length(pronouns) <= 30),
  add column if not exists height_cm int check (height_cm is null or height_cm between 120 and 230),
  add column if not exists body_type text not null default '' check (char_length(body_type) <= 30),
  add column if not exists relationship_status text not null default '' check (char_length(relationship_status) <= 30),
  add column if not exists languages text[] not null default '{}' check (cardinality(languages) <= 8),
  add column if not exists drinking text not null default '' check (char_length(drinking) <= 20),
  add column if not exists smoking text not null default '' check (char_length(smoking) <= 20),
  add column if not exists prompts jsonb not null default '[]'::jsonb
    check (jsonb_typeof(prompts) = 'array' and jsonb_array_length(prompts) <= 3 and length(prompts::text) <= 2000),
  add column if not exists available_until timestamptz,
  add column if not exists show_online boolean not null default true,
  add column if not exists show_distance boolean not null default true,
  add column if not exists dm_policy text not null default 'everyone' check (dm_policy in ('everyone','verified','matches')),
  add column if not exists discover_prefs jsonb not null default '{}'::jsonb check (length(discover_prefs::text) <= 1000);

grant update (pronouns, height_cm, body_type, relationship_status, languages, drinking, smoking, prompts,
  show_online, show_distance, dm_policy, discover_prefs) on public.vl_profiles to authenticated;

-- ---------- LOCATION (private table; others only ever see a rounded distance) ----------
create table if not exists public.vl_locations (
  user_id uuid primary key references public.vl_profiles(id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  updated_at timestamptz not null default now()
);
alter table public.vl_locations enable row level security;
grant select, insert, update, delete on public.vl_locations to authenticated;
create policy vl_locations_own on public.vl_locations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.vl_locations_round() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- ~1 km precision so exact positions are never stored
  new.lat := round(new.lat::numeric, 2)::double precision;
  new.lng := round(new.lng::numeric, 2)::double precision;
  new.updated_at := now();
  return new;
end $$;
create trigger vl_locations_round before insert or update on public.vl_locations
  for each row execute function public.vl_locations_round();

create or replace function public.vl_distance_km(a uuid, b uuid) returns int
language sql stable security definer set search_path = '' as $$
  select round(6371 * 2 * asin(sqrt(
      power(sin(radians(lb.lat - la.lat) / 2), 2)
      + cos(radians(la.lat)) * cos(radians(lb.lat)) * power(sin(radians(lb.lng - la.lng) / 2), 2)
    )))::int
  from public.vl_locations la, public.vl_locations lb
  where la.user_id = a and lb.user_id = b;
$$;

-- ---------- DISCOVER v2 (filters + distance) ----------
create or replace function public.vl_discover2(
  p_genders text[] default null,
  p_age_min int default 18,
  p_age_max int default 99,
  p_max_km int default null,
  p_verified_only boolean default false,
  p_online_only boolean default false,
  p_available_only boolean default false,
  p_limit int default 30)
returns table (profile public.vl_profiles, distance_km int)
language sql stable security invoker set search_path = '' as $$
  select p, case when p.show_distance then public.vl_distance_km(auth.uid(), p.id) end
  from public.vl_profiles p
  where p.id <> auth.uid()
    and not p.is_banned and not p.under_review
    and (p_genders is null or cardinality(p_genders) = 0 or p.gender = any (p_genders))
    and p.birthdate <= (current_date - make_interval(years => greatest(coalesce(p_age_min, 18), 18)))::date
    and p.birthdate > (current_date - make_interval(years => least(coalesce(p_age_max, 99), 99) + 1))::date
    and (not coalesce(p_verified_only, false) or p.verification_status = 'verified')
    and (not coalesce(p_online_only, false) or (p.show_online and p.last_active_at > now() - interval '5 minutes'))
    and (not coalesce(p_available_only, false) or p.available_until > now())
    and (p_max_km is null or coalesce(public.vl_distance_km(auth.uid(), p.id), 1000000) <= p_max_km)
    and not exists (select 1 from public.vl_likes l where l.liker_id = auth.uid() and l.likee_id = p.id)
  order by (p.boost_until > now()) desc nulls last,
           (p.available_until > now()) desc nulls last,
           p.last_active_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50);
$$;

create or replace function public.vl_set_available(p_hours int) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare result timestamptz;
begin
  if auth.uid() is null then raise exception 'Not signed in.' using errcode = 'P0001'; end if;
  update public.vl_profiles
    set available_until = case when coalesce(p_hours, 0) <= 0 then null else now() + make_interval(hours => least(p_hours, 6)) end
    where id = auth.uid()
    returning available_until into result;
  return result;
end $$;

-- ---------- NOTIFICATIONS ----------
create table if not exists public.vl_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.vl_profiles(id) on delete cascade,
  kind text not null check (kind in ('like','super','match','comment','post_like','album_request','album_granted','verification','payment','system')),
  actor_id uuid references public.vl_profiles(id) on delete cascade,
  ref_id uuid,
  body text not null default '' check (char_length(body) <= 200),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists vl_notifications_user_idx on public.vl_notifications (user_id, created_at desc);
alter table public.vl_notifications enable row level security;
grant select, delete on public.vl_notifications to authenticated;
grant update (read_at) on public.vl_notifications to authenticated;
create policy vl_notifications_select on public.vl_notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy vl_notifications_update on public.vl_notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy vl_notifications_delete on public.vl_notifications for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.vl_notify(p_user uuid, p_kind text, p_actor uuid, p_ref uuid, p_body text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or p_user = p_actor then return; end if;
  if p_actor is not null and public.vl_is_blocked(p_user, p_actor) then return; end if;
  -- de-duplicate bursts (e.g. like/unlike/like) within a day
  if exists (select 1 from public.vl_notifications
             where user_id = p_user and kind = p_kind and actor_id is not distinct from p_actor
               and ref_id is not distinct from p_ref and created_at > now() - interval '1 day'
               and p_kind in ('post_like','album_request','like','super')
               and (p_actor is not null or p_ref is not null)) then
    return;
  end if;
  insert into public.vl_notifications (user_id, kind, actor_id, ref_id, body)
    values (p_user, p_kind, p_actor, p_ref, left(coalesce(p_body, ''), 200));
end $$;

-- likes: notify (who liked stays hidden: that's a Premium feature) + auto-match as before
create or replace function public.vl_likes_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind <> 'pass' and (tg_op = 'INSERT' or old.kind = 'pass') then
    perform public.vl_notify(new.likee_id, case when new.kind = 'super' then 'super' else 'like' end, null, null, '');
  end if;
  if new.kind <> 'pass' and public.vl_has_liked(new.likee_id, new.liker_id) then
    insert into public.vl_matches (user_a, user_b, source, started_by)
    values (least(new.liker_id, new.likee_id), greatest(new.liker_id, new.likee_id), 'mutual', new.liker_id)
    on conflict (user_a, user_b) do nothing;
  end if;
  return new;
end $$;

create or replace function public.vl_matches_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.source = 'mutual' then
    perform public.vl_notify(new.user_a, 'match', new.user_b, new.id, '');
    perform public.vl_notify(new.user_b, 'match', new.user_a, new.id, '');
  end if;
  return null;
end $$;
create trigger vl_matches_notify after insert on public.vl_matches
  for each row execute function public.vl_matches_notify();

create or replace function public.vl_comments_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare author uuid;
begin
  select author_id into author from public.vl_posts where id = new.post_id;
  perform public.vl_notify(author, 'comment', new.author_id, new.post_id, new.body);
  return null;
end $$;
create trigger vl_comments_notify after insert on public.vl_comments
  for each row execute function public.vl_comments_notify();

create or replace function public.vl_post_likes_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare author uuid;
begin
  select author_id into author from public.vl_posts where id = new.post_id;
  perform public.vl_notify(author, 'post_like', new.user_id, new.post_id, '');
  return null;
end $$;
create trigger vl_post_likes_notify after insert on public.vl_post_likes
  for each row execute function public.vl_post_likes_notify();

-- verification + payment outcomes also notify
create or replace function public.vl_admin_review_verification(p_id uuid, p_approve boolean, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare v public.vl_verifications;
begin
  if not public.vl_is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  select * into v from public.vl_verifications where id = p_id for update;
  if v.id is null then raise exception 'Not found.'; end if;
  update public.vl_verifications
    set status = case when p_approve then 'approved' else 'rejected' end,
        review_note = coalesce(p_note, ''), reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_id;
  update public.vl_profiles
    set verification_status = case when p_approve then 'verified' else 'rejected' end
    where id = v.user_id;
  perform public.vl_notify(v.user_id, 'verification', null, v.id,
    case when p_approve then 'You are verified. Photo posts, photo DMs and video calls are unlocked.'
         else 'Your verification was rejected. ' || coalesce(nullif(p_note, ''), 'Please try again.') end);
end $$;

create or replace function public.vl_apply_payment(p_payment_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare pay public.vl_payments; extra interval;
begin
  select * into pay from public.vl_payments where id = p_payment_id for update;
  if pay.id is null or pay.status = 'paid' then return; end if;
  extra := case pay.plan when 'week' then interval '7 days' when 'month' then interval '30 days' else interval '90 days' end;
  update public.vl_payments set status = 'paid', paid_at = now() where id = pay.id;
  update public.vl_profiles
    set premium_until = greatest(coalesce(premium_until, now()), now()) + extra
    where id = pay.user_id;
  perform public.vl_notify(pay.user_id, 'payment', null, pay.id, 'Premium is on. Enjoy!');
end $$;

-- ---------- PRIVATE ALBUM ----------
create table if not exists public.vl_private_photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.vl_profiles(id) on delete cascade,
  path text not null,
  is_explicit boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists vl_private_photos_owner_idx on public.vl_private_photos (owner_id, created_at desc);

create table if not exists public.vl_album_access (
  owner_id uuid not null references public.vl_profiles(id) on delete cascade,
  viewer_id uuid not null references public.vl_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, viewer_id),
  check (owner_id <> viewer_id)
);

create or replace function public.vl_has_album_access(p_owner uuid, p_viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_owner = p_viewer
      or (exists (select 1 from public.vl_album_access where owner_id = p_owner and viewer_id = p_viewer)
          and not public.vl_is_blocked(p_owner, p_viewer));
$$;

alter table public.vl_private_photos enable row level security;
alter table public.vl_album_access enable row level security;
grant select, delete on public.vl_private_photos to authenticated;
grant insert (owner_id, path, is_explicit) on public.vl_private_photos to authenticated;
grant select, insert, delete on public.vl_album_access to authenticated;

create policy vl_private_photos_select on public.vl_private_photos for select to authenticated
  using ((select public.vl_is_admin()) or public.vl_has_album_access(owner_id, (select auth.uid())));
create policy vl_private_photos_insert on public.vl_private_photos for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy vl_private_photos_delete on public.vl_private_photos for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy vl_album_access_select on public.vl_album_access for select to authenticated
  using (owner_id = (select auth.uid()) or viewer_id = (select auth.uid()));
create policy vl_album_access_insert on public.vl_album_access for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.vl_are_matched(owner_id, viewer_id));
create policy vl_album_access_delete on public.vl_album_access for delete to authenticated
  using (owner_id = (select auth.uid()));

create or replace function public.vl_private_photos_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.vl_is_verified(new.owner_id) then
    raise exception 'Verify your profile to use a private album.' using errcode = 'P0001';
  end if;
  if new.path not like new.owner_id::text || '/private/%' then
    raise exception 'Invalid media path.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.vl_private_photos where owner_id = new.owner_id) >= 30 then
    raise exception 'Your private album is full (30 photos).' using errcode = 'P0001';
  end if;
  new.created_at := now();
  return new;
end $$;
create trigger vl_private_photos_before before insert on public.vl_private_photos
  for each row execute function public.vl_private_photos_before();

create or replace function public.vl_album_access_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.vl_notify(new.viewer_id, 'album_granted', new.owner_id, null, '');
  return null;
end $$;
create trigger vl_album_access_notify after insert on public.vl_album_access
  for each row execute function public.vl_album_access_notify();

create or replace function public.vl_album_count(p_owner uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.vl_private_photos where owner_id = p_owner;
$$;

create or replace function public.vl_request_album(p_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_owner = auth.uid() then return; end if;
  if not public.vl_are_matched(auth.uid(), p_owner) then
    raise exception 'You can ask matches for their private album.' using errcode = 'P0001';
  end if;
  perform public.vl_notify(p_owner, 'album_request', auth.uid(), null, '');
end $$;

-- ---------- PROFILE VIEWS ("who viewed me" is Premium) ----------
create table if not exists public.vl_profile_views (
  viewer_id uuid not null references public.vl_profiles(id) on delete cascade,
  viewed_id uuid not null references public.vl_profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (viewer_id, viewed_id),
  check (viewer_id <> viewed_id)
);
create index if not exists vl_profile_views_viewed_idx on public.vl_profile_views (viewed_id, viewed_at desc);
alter table public.vl_profile_views enable row level security;
grant select on public.vl_profile_views to authenticated;
create policy vl_profile_views_select on public.vl_profile_views for select to authenticated
  using (viewer_id = (select auth.uid()) or (viewed_id = (select auth.uid()) and (select public.vl_is_premium())));

create or replace function public.vl_record_view(p_target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or p_target is null or p_target = me then return; end if;
  if not public.vl_is_active(me) or public.vl_is_blocked(me, p_target) then return; end if;
  -- Premium incognito browses without leaving a trace
  if exists (select 1 from public.vl_profiles where id = me and incognito and premium_until > now()) then return; end if;
  insert into public.vl_profile_views (viewer_id, viewed_id) values (me, p_target)
  on conflict (viewer_id, viewed_id) do update set viewed_at = now();
end $$;

create or replace function public.vl_views_count() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.vl_profile_views v
  where v.viewed_id = auth.uid() and v.viewed_at > now() - interval '30 days'
    and not public.vl_is_blocked(v.viewer_id, v.viewed_id);
$$;

-- ---------- DM PRIVACY ----------
create or replace function public.vl_start_direct_chat(target uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); mid uuid; policy text;
begin
  if me is null then raise exception 'Not signed in.' using errcode = 'P0001'; end if;
  if target = me then raise exception 'You cannot message yourself.' using errcode = 'P0001'; end if;
  if not public.vl_is_visible(me) or not public.vl_is_visible(target) or public.vl_is_blocked(me, target) then
    raise exception 'This profile is not available.' using errcode = 'P0001';
  end if;
  select id into mid from public.vl_matches where user_a = least(me, target) and user_b = greatest(me, target);
  if mid is not null then return mid; end if;
  select dm_policy into policy from public.vl_profiles where id = target;
  if policy = 'matches' then
    raise exception 'This person only chats with matches. Like them instead.' using errcode = 'P0001';
  end if;
  if policy = 'verified' and not public.vl_is_verified(me) then
    raise exception 'This person only accepts messages from verified members.' using errcode = 'P0001';
  end if;
  if not public.vl_is_premium(me) then
    raise exception 'Messaging without a match is a Premium feature.' using errcode = 'P0001';
  end if;
  insert into public.vl_matches (user_a, user_b, source, started_by)
    values (least(me, target), greatest(me, target), 'direct', me)
    returning id into mid;
  return mid;
end $$;

-- ---------- DELETE MY VELVET PROFILE (login account is shared with other apps, so it stays) ----------
create or replace function public.vl_delete_my_profile() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in.' using errcode = 'P0001'; end if;
  delete from public.vl_profiles where id = auth.uid();
end $$;

-- ---------- ADMIN STATS ----------
create or replace function public.vl_admin_stats() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.vl_is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  return json_build_object(
    'members', (select count(*) from public.vl_profiles),
    'new_7d', (select count(*) from public.vl_profiles where created_at > now() - interval '7 days'),
    'active_24h', (select count(*) from public.vl_profiles where last_active_at > now() - interval '24 hours'),
    'verified', (select count(*) from public.vl_profiles where verification_status = 'verified'),
    'premium', (select count(*) from public.vl_profiles where premium_until > now()),
    'banned', (select count(*) from public.vl_profiles where is_banned),
    'matches', (select count(*) from public.vl_matches),
    'messages_24h', (select count(*) from public.vl_messages where created_at > now() - interval '24 hours'),
    'posts', (select count(*) from public.vl_posts where status = 'visible'),
    'open_reports', (select count(*) from public.vl_reports where status = 'open'),
    'pending_verifications', (select count(*) from public.vl_verifications where status = 'pending'),
    'revenue_30d', (select coalesce(sum(amount), 0) from public.vl_payments where status = 'paid' and paid_at > now() - interval '30 days')
  );
end $$;

-- ---------- STORAGE: private album paths ----------
create or replace function public.vl_media_can_read(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare f text[] := storage.foldername(p_name); mid uuid; owner uuid;
begin
  if auth.uid() is null then return false; end if;
  if public.vl_is_admin() or f[1] = auth.uid()::text then return true; end if;
  if not public.vl_is_active(auth.uid()) then return false; end if;
  if f[1] = 'dm' then
    begin mid := f[2]::uuid; exception when others then return false; end;
    return public.vl_is_match_member(mid, auth.uid());
  end if;
  if f[2] = 'private' then
    begin owner := f[1]::uuid; exception when others then return false; end;
    return public.vl_has_album_access(owner, auth.uid());
  end if;
  return true;
end $$;

create or replace function public.vl_media_can_write(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare f text[] := storage.foldername(p_name); mid uuid; me uuid := auth.uid();
begin
  if me is null then return false; end if;
  if exists (select 1 from public.vl_profiles where id = me and is_banned) then return false; end if;
  if f[1] = me::text then
    if f[2] = 'private' then return public.vl_is_verified(me); end if;
    return f[2] in ('avatar', 'photos', 'posts');
  end if;
  if f[1] = 'dm' and f[3] = me::text then
    begin mid := f[2]::uuid; exception when others then return false; end;
    return public.vl_can_message(mid) and public.vl_is_verified(me);
  end if;
  return false;
end $$;

-- ---------- REALTIME: chat typing/presence channels + notifications feed ----------
create or replace function public.vl_realtime_allowed(p_topic text, p_write boolean) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare parts text[]; target uuid; me uuid := auth.uid();
begin
  if me is null or p_topic is null or p_topic not like 'vl-%' then return false; end if;
  parts := string_to_array(p_topic, ':');
  if array_length(parts, 1) <> 2 then return false; end if;
  begin
    target := parts[2]::uuid;
  exception when others then
    return false;
  end;
  if parts[1] = 'vl-call' then
    return exists (
      select 1 from public.vl_calls c
      where c.id = target and (c.caller_id = me or c.callee_id = me)
        and c.status in ('ringing', 'accepted')
        and not public.vl_is_blocked(c.caller_id, c.callee_id)
    );
  elsif parts[1] = 'vl-chat' then
    return public.vl_can_message(target);
  end if;
  return false;
end $$;

do $$ begin
  begin alter publication supabase_realtime add table public.vl_notifications; exception when duplicate_object then null; end;
end $$;

-- ---------- FUNCTION PRIVILEGES (same rule as v1) ----------
do $$
declare fn record;
begin
  for fn in
    select p.oid::regprocedure as sig, p.prorettype = 'trigger'::regtype as is_trigger
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'vl\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    execute format('grant execute on function %s to service_role', fn.sig);
    if not fn.is_trigger then
      execute format('grant execute on function %s to authenticated', fn.sig);
    end if;
  end loop;
end $$;
revoke execute on function public.vl_apply_payment(uuid) from authenticated;
revoke execute on function public.vl_notify(uuid, text, uuid, uuid, text) from authenticated;
