-- =====================================================================
-- Velvet: RLS, column grants, RPCs, storage, realtime authorization
-- =====================================================================

-- ---------- CALLS (ringing + call log; signaling runs over Realtime broadcast) ----------
create table if not exists public.vl_calls (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.vl_matches(id) on delete cascade,
  caller_id uuid not null references public.vl_profiles(id) on delete cascade,
  callee_id uuid not null references public.vl_profiles(id) on delete cascade,
  status text not null default 'ringing' check (status in ('ringing','accepted','declined','ended','missed')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz
);
create index if not exists vl_calls_callee_idx on public.vl_calls (callee_id, created_at desc);

create or replace function public.vl_calls_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if public.vl_match_other(new.match_id, new.caller_id) is distinct from new.callee_id then
      raise exception 'You can only call your matches.' using errcode = 'P0001';
    end if;
    if not public.vl_is_verified(new.caller_id) or not public.vl_is_verified(new.callee_id) then
      raise exception 'Video calls need both of you to be verified.' using errcode = 'P0001';
    end if;
    if public.vl_is_blocked(new.caller_id, new.callee_id) or not public.vl_is_visible(new.callee_id) then
      raise exception 'This profile is not available.' using errcode = 'P0001';
    end if;
    update public.vl_calls set status = 'missed', ended_at = now()
      where match_id = new.match_id and status = 'ringing' and created_at < now() - interval '60 seconds';
    if exists (select 1 from public.vl_calls where match_id = new.match_id and status in ('ringing','accepted')
               and created_at > now() - interval '4 hours') then
      raise exception 'A call is already in progress.' using errcode = 'P0001';
    end if;
    new.status := 'ringing';
    new.created_at := now();
    new.answered_at := null;
    new.ended_at := null;
  else
    if old.status in ('declined','ended','missed') then
      new.status := old.status;
    end if;
    -- only the person being called can accept or decline
    if new.status in ('accepted','declined') and new.status <> old.status
       and auth.uid() is distinct from old.callee_id then
      new.status := old.status;
    end if;
    if new.status = 'accepted' and old.status = 'ringing' then new.answered_at := now(); end if;
    if new.status in ('declined','ended','missed') and old.ended_at is null then new.ended_at := now(); end if;
  end if;
  return new;
end $$;
drop trigger if exists vl_calls_before on public.vl_calls;
create trigger vl_calls_before before insert or update on public.vl_calls
  for each row execute function public.vl_calls_before();

-- ---------- PAYMENTS: checkout link tracking ----------
alter table public.vl_payments add column if not exists checkout_id text;
alter table public.vl_payments add column if not exists checkout_signature text;
alter table public.vl_payments add column if not exists phone text;

alter table public.vl_calls         enable row level security;
alter table public.vl_profiles      enable row level security;
alter table public.vl_blocks        enable row level security;
alter table public.vl_likes         enable row level security;
alter table public.vl_matches       enable row level security;
alter table public.vl_messages      enable row level security;
alter table public.vl_posts         enable row level security;
alter table public.vl_post_likes    enable row level security;
alter table public.vl_comments      enable row level security;
alter table public.vl_reports       enable row level security;
alter table public.vl_verifications enable row level security;
alter table public.vl_payments      enable row level security;

-- Start from zero privileges, then grant exactly what the app needs.
revoke all on public.vl_profiles, public.vl_blocks, public.vl_likes, public.vl_matches,
  public.vl_messages, public.vl_posts, public.vl_post_likes, public.vl_comments,
  public.vl_reports, public.vl_verifications, public.vl_payments from anon, authenticated;

grant select on public.vl_profiles to authenticated;
grant insert (id, display_name, birthdate, gender, looking_for, intentions, bio, city, interests, avatar_path, photo_paths)
  on public.vl_profiles to authenticated;
grant update (display_name, gender, looking_for, intentions, bio, city, interests, avatar_path, photo_paths,
  show_explicit, incognito, last_active_at)
  on public.vl_profiles to authenticated;

grant select, insert, delete on public.vl_blocks to authenticated;
grant select, insert, update, delete on public.vl_likes to authenticated;
grant select, delete on public.vl_matches to authenticated;
grant select on public.vl_messages to authenticated;
grant insert (match_id, sender_id, kind, body, media_path, is_explicit) on public.vl_messages to authenticated;
grant update (read_at) on public.vl_messages to authenticated;
grant select, delete on public.vl_posts to authenticated;
grant insert (author_id, body, media_paths, is_explicit, visibility, consent_confirmed) on public.vl_posts to authenticated;
grant select, insert, delete on public.vl_post_likes to authenticated;
grant select, delete on public.vl_comments to authenticated;
grant insert (post_id, author_id, body) on public.vl_comments to authenticated;
grant select on public.vl_reports to authenticated;
grant insert (reporter_id, target_type, target_id, target_user_id, reason, details) on public.vl_reports to authenticated;
grant select on public.vl_verifications to authenticated;
grant insert (user_id, id_doc_path, selfie_path) on public.vl_verifications to authenticated;
grant select on public.vl_payments to authenticated;
revoke all on public.vl_calls from anon, authenticated;
grant select on public.vl_calls to authenticated;
grant insert (match_id, caller_id, callee_id) on public.vl_calls to authenticated;
grant update (status) on public.vl_calls to authenticated;

-- ---------- CALLS ----------
drop policy if exists vl_calls_select on public.vl_calls;
create policy vl_calls_select on public.vl_calls for select to authenticated
  using (caller_id = (select auth.uid()) or callee_id = (select auth.uid()));
drop policy if exists vl_calls_insert on public.vl_calls;
create policy vl_calls_insert on public.vl_calls for insert to authenticated
  with check (caller_id = (select auth.uid()));
drop policy if exists vl_calls_update on public.vl_calls;
create policy vl_calls_update on public.vl_calls for update to authenticated
  using (caller_id = (select auth.uid()) or callee_id = (select auth.uid()))
  with check (caller_id = (select auth.uid()) or callee_id = (select auth.uid()));

-- ---------- PROFILES ----------
drop policy if exists vl_profiles_select on public.vl_profiles;
create policy vl_profiles_select on public.vl_profiles for select to authenticated using (
  id = (select auth.uid())
  or (select public.vl_is_admin())
  or (
    not is_banned and not under_review
    and (select public.vl_is_active((select auth.uid())))
    and not public.vl_is_blocked(id, (select auth.uid()))
    and (
      not incognito
      or public.vl_has_liked(id, (select auth.uid()))
      or public.vl_are_matched(id, (select auth.uid()))
    )
  )
);
drop policy if exists vl_profiles_insert on public.vl_profiles;
create policy vl_profiles_insert on public.vl_profiles for insert to authenticated
  with check (id = (select auth.uid()));
drop policy if exists vl_profiles_update on public.vl_profiles;
create policy vl_profiles_update on public.vl_profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------- BLOCKS ----------
drop policy if exists vl_blocks_all on public.vl_blocks;
create policy vl_blocks_all on public.vl_blocks for all to authenticated
  using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));

-- ---------- LIKES ----------
drop policy if exists vl_likes_select on public.vl_likes;
create policy vl_likes_select on public.vl_likes for select to authenticated using (
  liker_id = (select auth.uid())
  -- "See who liked you" is Premium
  or (likee_id = (select auth.uid()) and kind <> 'pass' and (select public.vl_is_premium()))
);
drop policy if exists vl_likes_write on public.vl_likes;
create policy vl_likes_write on public.vl_likes for insert to authenticated
  with check (liker_id = (select auth.uid()) and (select public.vl_is_active((select auth.uid()))));
drop policy if exists vl_likes_update on public.vl_likes;
create policy vl_likes_update on public.vl_likes for update to authenticated
  using (liker_id = (select auth.uid())) with check (liker_id = (select auth.uid()));
drop policy if exists vl_likes_delete on public.vl_likes;
create policy vl_likes_delete on public.vl_likes for delete to authenticated
  using (liker_id = (select auth.uid()));

-- ---------- MATCHES ----------
drop policy if exists vl_matches_select on public.vl_matches;
create policy vl_matches_select on public.vl_matches for select to authenticated using (
  (select public.vl_is_admin())
  or ((user_a = (select auth.uid()) or user_b = (select auth.uid())) and not public.vl_is_blocked(user_a, user_b))
);
drop policy if exists vl_matches_delete on public.vl_matches;
create policy vl_matches_delete on public.vl_matches for delete to authenticated
  using (user_a = (select auth.uid()) or user_b = (select auth.uid()));

-- ---------- MESSAGES ----------
drop policy if exists vl_messages_select on public.vl_messages;
create policy vl_messages_select on public.vl_messages for select to authenticated using (
  (select public.vl_is_admin())
  or (not hidden and public.vl_is_match_member(match_id, (select auth.uid())))
);
drop policy if exists vl_messages_insert on public.vl_messages;
create policy vl_messages_insert on public.vl_messages for insert to authenticated with check (
  sender_id = (select auth.uid()) and public.vl_can_message(match_id)
);
drop policy if exists vl_messages_update on public.vl_messages;
create policy vl_messages_update on public.vl_messages for update to authenticated
  using (sender_id <> (select auth.uid()) and public.vl_is_match_member(match_id, (select auth.uid())))
  with check (sender_id <> (select auth.uid()) and public.vl_is_match_member(match_id, (select auth.uid())));

-- ---------- POSTS ----------
drop policy if exists vl_posts_select on public.vl_posts;
create policy vl_posts_select on public.vl_posts for select to authenticated using (
  author_id = (select auth.uid())
  or (select public.vl_is_admin())
  or (
    status = 'visible'
    and (select public.vl_is_active((select auth.uid())))
    and public.vl_is_visible(author_id)
    and not public.vl_is_blocked(author_id, (select auth.uid()))
    and (
      visibility = 'public'
      or (visibility = 'matches' and public.vl_are_matched(author_id, (select auth.uid())))
      or (visibility = 'premium' and (select public.vl_is_premium()))
    )
  )
);
drop policy if exists vl_posts_insert on public.vl_posts;
create policy vl_posts_insert on public.vl_posts for insert to authenticated with check (
  author_id = (select auth.uid()) and (select public.vl_is_visible((select auth.uid())))
);
drop policy if exists vl_posts_delete on public.vl_posts;
create policy vl_posts_delete on public.vl_posts for delete to authenticated
  using (author_id = (select auth.uid()));

-- ---------- POST LIKES ----------
drop policy if exists vl_post_likes_select on public.vl_post_likes;
create policy vl_post_likes_select on public.vl_post_likes for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists vl_post_likes_insert on public.vl_post_likes;
create policy vl_post_likes_insert on public.vl_post_likes for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (select 1 from public.vl_posts p where p.id = post_id)
);
drop policy if exists vl_post_likes_delete on public.vl_post_likes;
create policy vl_post_likes_delete on public.vl_post_likes for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- COMMENTS ----------
drop policy if exists vl_comments_select on public.vl_comments;
create policy vl_comments_select on public.vl_comments for select to authenticated using (
  (select public.vl_is_admin())
  or (
    not hidden
    and exists (select 1 from public.vl_posts p where p.id = post_id)
    and not public.vl_is_blocked(author_id, (select auth.uid()))
    and public.vl_is_visible(author_id)
  )
);
drop policy if exists vl_comments_insert on public.vl_comments;
create policy vl_comments_insert on public.vl_comments for insert to authenticated with check (
  author_id = (select auth.uid())
  and (select public.vl_is_visible((select auth.uid())))
  and exists (
    select 1 from public.vl_posts p
    where p.id = post_id and not public.vl_is_blocked(p.author_id, (select auth.uid()))
  )
);
drop policy if exists vl_comments_delete on public.vl_comments;
create policy vl_comments_delete on public.vl_comments for delete to authenticated using (
  author_id = (select auth.uid())
  or exists (select 1 from public.vl_posts p where p.id = post_id and p.author_id = (select auth.uid()))
);

-- ---------- REPORTS ----------
drop policy if exists vl_reports_select on public.vl_reports;
create policy vl_reports_select on public.vl_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.vl_is_admin()));
drop policy if exists vl_reports_insert on public.vl_reports;
create policy vl_reports_insert on public.vl_reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and (select public.vl_is_active((select auth.uid()))));

-- ---------- VERIFICATIONS ----------
drop policy if exists vl_verifications_select on public.vl_verifications;
create policy vl_verifications_select on public.vl_verifications for select to authenticated
  using (user_id = (select auth.uid()) or (select public.vl_is_admin()));
drop policy if exists vl_verifications_insert on public.vl_verifications;
create policy vl_verifications_insert on public.vl_verifications for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.vl_is_active((select auth.uid()))));

-- ---------- PAYMENTS ----------
drop policy if exists vl_payments_select on public.vl_payments;
create policy vl_payments_select on public.vl_payments for select to authenticated
  using (user_id = (select auth.uid()) or (select public.vl_is_admin()));

-- =====================================================================
-- RPCs
-- =====================================================================

create or replace function public.vl_discover(p_genders text[] default null, p_limit int default 30)
returns setof public.vl_profiles
language sql stable security invoker set search_path = '' as $$
  select p.* from public.vl_profiles p
  where p.id <> auth.uid()
    and not p.is_banned and not p.under_review
    and (p_genders is null or cardinality(p_genders) = 0 or p.gender = any (p_genders))
    and not exists (select 1 from public.vl_likes l where l.liker_id = auth.uid() and l.likee_id = p.id)
  order by (p.boost_until is not null and p.boost_until > now()) desc, p.last_active_at desc
  limit least(greatest(p_limit, 1), 50);
$$;

create or replace function public.vl_likes_received_count() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.vl_likes l
  where l.likee_id = auth.uid() and l.kind <> 'pass'
    and not public.vl_are_matched(l.liker_id, l.likee_id)
    and not public.vl_is_blocked(l.liker_id, l.likee_id);
$$;

create or replace function public.vl_start_direct_chat(target uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); mid uuid;
begin
  if me is null then raise exception 'Not signed in.' using errcode = 'P0001'; end if;
  if target = me then raise exception 'You cannot message yourself.' using errcode = 'P0001'; end if;
  if not public.vl_is_visible(me) or not public.vl_is_visible(target) or public.vl_is_blocked(me, target) then
    raise exception 'This profile is not available.' using errcode = 'P0001';
  end if;
  select id into mid from public.vl_matches where user_a = least(me, target) and user_b = greatest(me, target);
  if mid is not null then return mid; end if;
  if not public.vl_is_premium(me) then
    raise exception 'Messaging without a match is a Premium feature.' using errcode = 'P0001';
  end if;
  insert into public.vl_matches (user_a, user_b, source, started_by)
    values (least(me, target), greatest(me, target), 'direct', me)
    returning id into mid;
  return mid;
end $$;

create or replace function public.vl_boost() returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); cur timestamptz; result timestamptz;
begin
  if not public.vl_is_premium(me) then
    raise exception 'Boost is a Premium feature.' using errcode = 'P0001';
  end if;
  select boost_until into cur from public.vl_profiles where id = me;
  if cur is not null and cur - interval '30 minutes' > now() - interval '24 hours' then
    raise exception 'You can boost once every 24 hours.' using errcode = 'P0001';
  end if;
  update public.vl_profiles set boost_until = now() + interval '30 minutes' where id = me
    returning boost_until into result;
  return result;
end $$;

-- Called only by the IntaSend webhook (service role).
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
end $$;

-- ---------- ADMIN ----------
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
end $$;

create or replace function public.vl_admin_handle_report(p_id uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.vl_reports;
begin
  if not public.vl_is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  if p_action not in ('dismiss', 'remove', 'ban', 'restore') then raise exception 'Unknown action.'; end if;
  select * into r from public.vl_reports where id = p_id for update;
  if r.id is null then raise exception 'Not found.'; end if;

  if p_action in ('remove', 'ban') then
    if r.target_type = 'post' then update public.vl_posts set status = 'removed' where id = r.target_id;
    elsif r.target_type = 'message' then update public.vl_messages set hidden = true where id = r.target_id;
    elsif r.target_type = 'comment' then update public.vl_comments set hidden = true where id = r.target_id;
    end if;
  end if;
  if p_action = 'ban' and r.target_user_id is not null then
    update public.vl_profiles set is_banned = true where id = r.target_user_id and role <> 'admin';
    update public.vl_posts set status = 'removed' where author_id = r.target_user_id;
  end if;
  if p_action in ('restore', 'dismiss') then
    if r.target_type = 'post' then update public.vl_posts set status = 'visible' where id = r.target_id and status = 'hidden';
    elsif r.target_type = 'message' then update public.vl_messages set hidden = false where id = r.target_id;
    elsif r.target_type = 'comment' then update public.vl_comments set hidden = false where id = r.target_id;
    end if;
    if r.target_user_id is not null and not exists (
      select 1 from public.vl_reports where target_user_id = r.target_user_id and status = 'open' and id <> r.id
        and reason in ('underage', 'non_consensual')
    ) then
      update public.vl_profiles set under_review = false where id = r.target_user_id;
    end if;
  end if;

  update public.vl_reports
    set status = case when p_action in ('dismiss', 'restore') then 'dismissed' else 'actioned' end,
        handled_by = auth.uid(), handled_at = now()
    where id = p_id;
end $$;

create or replace function public.vl_admin_set_ban(p_user uuid, p_banned boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.vl_is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  update public.vl_profiles set is_banned = p_banned, under_review = false where id = p_user and role <> 'admin';
end $$;

-- ---------- REALTIME (private broadcast channels for call signaling) ----------
-- Topic: 'vl-call:<call_id>' carries SDP offers/answers and ICE candidates.
-- Only the caller and callee of a live call may join it.
create or replace function public.vl_realtime_allowed(p_topic text, p_write boolean) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare parts text[]; target uuid; me uuid := auth.uid();
begin
  if me is null or p_topic is null or p_topic not like 'vl-call:%' then return false; end if;
  parts := string_to_array(p_topic, ':');
  if array_length(parts, 1) <> 2 then return false; end if;
  begin
    target := parts[2]::uuid;
  exception when others then
    return false;
  end;
  return exists (
    select 1 from public.vl_calls c
    where c.id = target and (c.caller_id = me or c.callee_id = me)
      and c.status in ('ringing', 'accepted')
      and not public.vl_is_blocked(c.caller_id, c.callee_id)
  );
end $$;

drop policy if exists "vl realtime receive" on realtime.messages;
create policy "vl realtime receive" on realtime.messages for select to authenticated
  using (public.vl_realtime_allowed((select realtime.topic()), false));
drop policy if exists "vl realtime send" on realtime.messages;
create policy "vl realtime send" on realtime.messages for insert to authenticated
  with check (public.vl_realtime_allowed((select realtime.topic()), true));

-- Postgres changes for chat + new matches
do $$ begin
  begin alter publication supabase_realtime add table public.vl_messages; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.vl_matches; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.vl_calls; exception when duplicate_object then null; end;
end $$;

-- ---------- STORAGE ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('vl-media', 'vl-media', false, 15728640, array['image/jpeg','image/png','image/webp','image/gif','image/heic']),
  ('vl-verification', 'vl-verification', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do nothing;

-- Paths: '<uid>/avatar/..', '<uid>/photos/..', '<uid>/posts/..', 'dm/<match_id>/<uid>/..'
create or replace function public.vl_media_can_read(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare f text[] := storage.foldername(p_name); mid uuid;
begin
  if auth.uid() is null then return false; end if;
  if public.vl_is_admin() or f[1] = auth.uid()::text then return true; end if;
  if not public.vl_is_active(auth.uid()) then return false; end if;
  if f[1] = 'dm' then
    begin mid := f[2]::uuid; exception when others then return false; end;
    return public.vl_is_match_member(mid, auth.uid());
  end if;
  return true;
end $$;

create or replace function public.vl_media_can_write(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare f text[] := storage.foldername(p_name); mid uuid; me uuid := auth.uid();
begin
  if me is null then return false; end if;
  -- banned users can't upload; brand-new users (no profile yet) can, so onboarding photos work
  if exists (select 1 from public.vl_profiles where id = me and is_banned) then return false; end if;
  if f[1] = me::text then return f[2] in ('avatar', 'photos', 'posts'); end if;
  if f[1] = 'dm' and f[3] = me::text then
    begin mid := f[2]::uuid; exception when others then return false; end;
    return public.vl_can_message(mid) and public.vl_is_verified(me);
  end if;
  return false;
end $$;

drop policy if exists vl_media_select on storage.objects;
create policy vl_media_select on storage.objects for select to authenticated
  using (bucket_id = 'vl-media' and public.vl_media_can_read(name));
drop policy if exists vl_media_insert on storage.objects;
create policy vl_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'vl-media' and public.vl_media_can_write(name));
drop policy if exists vl_media_delete on storage.objects;
create policy vl_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'vl-media' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (storage.foldername(name))[3] = (select auth.uid())::text
  ));

drop policy if exists vl_verif_select on storage.objects;
create policy vl_verif_select on storage.objects for select to authenticated
  using (bucket_id = 'vl-verification' and (
    (storage.foldername(name))[1] = (select auth.uid())::text or (select public.vl_is_admin())
  ));
drop policy if exists vl_verif_insert on storage.objects;
create policy vl_verif_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'vl-verification' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------- FUNCTION PRIVILEGES ----------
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
    -- trigger functions are never called directly; everything else backs RLS or an RPC
    if not fn.is_trigger then
      execute format('grant execute on function %s to authenticated', fn.sig);
    end if;
  end loop;
end $$;
revoke execute on function public.vl_apply_payment(uuid) from authenticated;
