-- =====================================================================
-- Velvet (18+ meetups) schema. Every object is prefixed vl_ so it can
-- live next to other apps (hh_, nm_) in the same Supabase project.
-- Nothing here touches auth.users triggers or other apps' tables.
-- =====================================================================

-- ---------- PROFILES ----------
create table if not exists public.vl_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  birthdate date not null,
  gender text not null check (gender in ('woman','man','nonbinary','trans_woman','trans_man','other')),
  looking_for text[] not null default '{}',
  intentions text[] not null default '{}',
  bio text not null default '' check (char_length(bio) <= 500),
  city text not null default '' check (char_length(city) <= 60),
  interests text[] not null default '{}' check (cardinality(interests) <= 12),
  avatar_path text,
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 6),
  show_explicit boolean not null default false,
  incognito boolean not null default false,
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified','pending','verified','rejected')),
  role text not null default 'user' check (role in ('user','admin')),
  is_banned boolean not null default false,
  under_review boolean not null default false,
  premium_until timestamptz,
  boost_until timestamptz,
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- 18+ is enforced by the database, not just the UI.
create or replace function public.vl_enforce_age() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.birthdate > (current_date - interval '18 years')::date then
    raise exception 'You must be 18 or older to use Velvet.' using errcode = 'P0001';
  end if;
  if new.birthdate < (current_date - interval '100 years')::date then
    raise exception 'Please enter a real birthdate.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists vl_profiles_age on public.vl_profiles;
create trigger vl_profiles_age before insert or update of birthdate on public.vl_profiles
  for each row execute function public.vl_enforce_age();

-- ---------- BLOCKS ----------
create table if not exists public.vl_blocks (
  blocker_id uuid not null references public.vl_profiles(id) on delete cascade,
  blocked_id uuid not null references public.vl_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- ---------- LIKES / MATCHES ----------
create table if not exists public.vl_likes (
  liker_id uuid not null references public.vl_profiles(id) on delete cascade,
  likee_id uuid not null references public.vl_profiles(id) on delete cascade,
  kind text not null default 'like' check (kind in ('like','super','pass')),
  created_at timestamptz not null default now(),
  primary key (liker_id, likee_id),
  check (liker_id <> likee_id)
);
create index if not exists vl_likes_likee_idx on public.vl_likes (likee_id, created_at desc);

create table if not exists public.vl_matches (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.vl_profiles(id) on delete cascade,
  user_b uuid not null references public.vl_profiles(id) on delete cascade,
  source text not null default 'mutual' check (source in ('mutual','direct')),
  started_by uuid references public.vl_profiles(id) on delete set null,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (user_a, user_b)
);
create index if not exists vl_matches_b_idx on public.vl_matches (user_b);

-- ---------- MESSAGES ----------
create table if not exists public.vl_messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.vl_matches(id) on delete cascade,
  sender_id uuid not null references public.vl_profiles(id) on delete cascade,
  kind text not null default 'text' check (kind in ('text','image','call')),
  body text not null default '' check (char_length(body) <= 2000),
  media_path text,
  is_explicit boolean not null default false,
  hidden boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists vl_messages_match_idx on public.vl_messages (match_id, created_at desc);

-- ---------- POSTS ----------
create table if not exists public.vl_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.vl_profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  media_paths text[] not null default '{}' check (cardinality(media_paths) <= 6),
  is_explicit boolean not null default false,
  visibility text not null default 'public' check (visibility in ('public','matches','premium')),
  consent_confirmed boolean not null default false,
  status text not null default 'visible' check (status in ('visible','hidden','removed')),
  like_count int not null default 0,
  comment_count int not null default 0,
  created_at timestamptz not null default now(),
  check (char_length(body) > 0 or cardinality(media_paths) > 0)
);
create index if not exists vl_posts_created_idx on public.vl_posts (created_at desc);
create index if not exists vl_posts_author_idx on public.vl_posts (author_id, created_at desc);

create table if not exists public.vl_post_likes (
  post_id uuid not null references public.vl_posts(id) on delete cascade,
  user_id uuid not null references public.vl_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.vl_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.vl_posts(id) on delete cascade,
  author_id uuid not null references public.vl_profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists vl_comments_post_idx on public.vl_comments (post_id, created_at);

-- ---------- SAFETY ----------
create table if not exists public.vl_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.vl_profiles(id) on delete cascade,
  target_type text not null check (target_type in ('profile','post','message','comment')),
  target_id uuid not null,
  target_user_id uuid references public.vl_profiles(id) on delete set null,
  reason text not null check (reason in ('underage','non_consensual','harassment','spam','scam','illegal','impersonation','other')),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open','actioned','dismissed')),
  handled_by uuid references public.vl_profiles(id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists vl_reports_status_idx on public.vl_reports (status, created_at desc);

create table if not exists public.vl_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.vl_profiles(id) on delete cascade,
  id_doc_path text not null,
  selfie_path text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  review_note text not null default '',
  reviewed_by uuid references public.vl_profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists vl_verifications_one_pending
  on public.vl_verifications (user_id) where status = 'pending';

-- ---------- PAYMENTS (IntaSend) ----------
create table if not exists public.vl_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.vl_profiles(id) on delete cascade,
  plan text not null check (plan in ('week','month','quarter')),
  amount numeric(10,2) not null,
  currency text not null default 'KES',
  method text not null check (method in ('mpesa','checkout')),
  status text not null default 'pending' check (status in ('pending','processing','paid','failed')),
  invoice_id text,
  checkout_url text,
  failed_reason text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists vl_payments_user_idx on public.vl_payments (user_id, created_at desc);
create unique index if not exists vl_payments_invoice_idx on public.vl_payments (invoice_id) where invoice_id is not null;

-- =====================================================================
-- HELPERS (security definer so RLS policies can use them safely)
-- =====================================================================
create or replace function public.vl_is_admin(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vl_profiles where id = uid and role = 'admin' and not is_banned);
$$;

create or replace function public.vl_is_active(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vl_profiles where id = uid and not is_banned);
$$;

create or replace function public.vl_is_visible(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vl_profiles where id = uid and not is_banned and not under_review);
$$;

create or replace function public.vl_is_premium(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vl_profiles where id = uid and premium_until > now());
$$;

create or replace function public.vl_is_verified(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vl_profiles where id = uid and verification_status = 'verified' and not is_banned);
$$;

create or replace function public.vl_is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vl_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

create or replace function public.vl_are_matched(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vl_matches where user_a = least(a, b) and user_b = greatest(a, b));
$$;

create or replace function public.vl_has_liked(liker uuid, likee uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vl_likes where liker_id = liker and likee_id = likee and kind <> 'pass');
$$;

create or replace function public.vl_is_match_member(mid uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vl_matches where id = mid and (user_a = uid or user_b = uid));
$$;

create or replace function public.vl_match_other(mid uuid, uid uuid default auth.uid()) returns uuid
language sql stable security definer set search_path = '' as $$
  select case when user_a = uid then user_b else user_a end
  from public.vl_matches where id = mid and (user_a = uid or user_b = uid);
$$;

create or replace function public.vl_can_message(mid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); other uuid;
begin
  other := public.vl_match_other(mid, me);
  if other is null then return false; end if;
  return public.vl_is_active(me) and public.vl_is_visible(other) and not public.vl_is_blocked(me, other);
end $$;

-- =====================================================================
-- TRIGGERS
-- =====================================================================

-- Profiles: premium-only toggles
create or replace function public.vl_profiles_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.incognito and not coalesce(old.incognito, false) and not public.vl_is_premium(new.id) then
    raise exception 'Incognito mode is a Premium feature.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists vl_profiles_guard on public.vl_profiles;
create trigger vl_profiles_guard before update on public.vl_profiles
  for each row execute function public.vl_profiles_guard();

-- Likes: free daily limit, super likes premium, auto-match
create or replace function public.vl_likes_before() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cnt int; prem boolean;
begin
  if new.kind = 'pass' then return new; end if;
  if public.vl_is_blocked(new.liker_id, new.likee_id) or not public.vl_is_visible(new.likee_id) then
    raise exception 'This profile is not available.' using errcode = 'P0001';
  end if;
  prem := public.vl_is_premium(new.liker_id);
  if new.kind = 'super' and not prem then
    raise exception 'Super likes are a Premium feature.' using errcode = 'P0001';
  end if;
  if not prem then
    select count(*) into cnt from public.vl_likes
      where liker_id = new.liker_id and kind <> 'pass' and created_at > now() - interval '24 hours';
    if cnt >= 25 then
      raise exception 'You used all 25 free likes today. Go Premium for unlimited likes.' using errcode = 'P0001';
    end if;
  end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists vl_likes_before on public.vl_likes;
create trigger vl_likes_before before insert or update on public.vl_likes
  for each row execute function public.vl_likes_before();

create or replace function public.vl_likes_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind <> 'pass' and public.vl_has_liked(new.likee_id, new.liker_id) then
    insert into public.vl_matches (user_a, user_b, source, started_by)
    values (least(new.liker_id, new.likee_id), greatest(new.liker_id, new.likee_id), 'mutual', new.liker_id)
    on conflict (user_a, user_b) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists vl_likes_after on public.vl_likes;
create trigger vl_likes_after after insert or update on public.vl_likes
  for each row execute function public.vl_likes_after();

-- Messages: media only from verified users, bump last_message_at
create or replace function public.vl_messages_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.media_path is not null then
    if not public.vl_is_verified(new.sender_id) then
      raise exception 'Verify your profile to send photos.' using errcode = 'P0001';
    end if;
    if new.media_path not like 'dm/' || new.match_id::text || '/' || new.sender_id::text || '/%' then
      raise exception 'Invalid media path.' using errcode = 'P0001';
    end if;
  end if;
  new.hidden := false;
  new.read_at := null;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists vl_messages_before on public.vl_messages;
create trigger vl_messages_before before insert on public.vl_messages
  for each row execute function public.vl_messages_before();

create or replace function public.vl_messages_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.vl_matches set last_message_at = new.created_at where id = new.match_id;
  return new;
end $$;
drop trigger if exists vl_messages_after on public.vl_messages;
create trigger vl_messages_after after insert on public.vl_messages
  for each row execute function public.vl_messages_after();

-- Posts: media requires verified author + consent confirmation
create or replace function public.vl_posts_before() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p text;
begin
  if cardinality(new.media_paths) > 0 then
    if not public.vl_is_verified(new.author_id) then
      raise exception 'Verify your profile before posting photos.' using errcode = 'P0001';
    end if;
    if not new.consent_confirmed then
      raise exception 'Confirm that everyone shown is 18+ and consented.' using errcode = 'P0001';
    end if;
    foreach p in array new.media_paths loop
      if p not like new.author_id::text || '/posts/%' then
        raise exception 'Invalid media path.' using errcode = 'P0001';
      end if;
    end loop;
  end if;
  if new.visibility = 'premium' and not public.vl_is_premium(new.author_id) then
    raise exception 'Premium-only posts are a Premium feature.' using errcode = 'P0001';
  end if;
  new.status := 'visible';
  new.like_count := 0;
  new.comment_count := 0;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists vl_posts_before on public.vl_posts;
create trigger vl_posts_before before insert on public.vl_posts
  for each row execute function public.vl_posts_before();

create or replace function public.vl_post_counts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'vl_post_likes' then
    if tg_op = 'INSERT' then
      update public.vl_posts set like_count = like_count + 1 where id = new.post_id;
    else
      update public.vl_posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
    end if;
  else
    if tg_op = 'INSERT' then
      update public.vl_posts set comment_count = comment_count + 1 where id = new.post_id;
    else
      update public.vl_posts set comment_count = greatest(comment_count - 1, 0) where id = old.post_id;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists vl_post_likes_count on public.vl_post_likes;
create trigger vl_post_likes_count after insert or delete on public.vl_post_likes
  for each row execute function public.vl_post_counts();
drop trigger if exists vl_comments_count on public.vl_comments;
create trigger vl_comments_count after insert or delete on public.vl_comments
  for each row execute function public.vl_post_counts();

-- Reports: underage / non-consensual reports hide content immediately
create or replace function public.vl_reports_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare distinct_reporters int;
begin
  if new.reason in ('underage', 'non_consensual') then
    if new.target_type = 'post' then
      update public.vl_posts set status = 'hidden' where id = new.target_id and status = 'visible';
    elsif new.target_type = 'message' then
      update public.vl_messages set hidden = true where id = new.target_id;
    elsif new.target_type = 'comment' then
      update public.vl_comments set hidden = true where id = new.target_id;
    elsif new.target_type = 'profile' then
      update public.vl_profiles set under_review = true where id = new.target_id;
    end if;
  end if;
  if new.target_user_id is not null then
    select count(distinct reporter_id) into distinct_reporters from public.vl_reports
      where target_user_id = new.target_user_id and status = 'open';
    if distinct_reporters >= 3 then
      update public.vl_profiles set under_review = true where id = new.target_user_id;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists vl_reports_after on public.vl_reports;
create trigger vl_reports_after after insert on public.vl_reports
  for each row execute function public.vl_reports_after();

-- Verifications: mark profile pending, force pending status on insert
create or replace function public.vl_verifications_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.id_doc_path not like new.user_id::text || '/%' or new.selfie_path not like new.user_id::text || '/%' then
    raise exception 'Invalid file path.' using errcode = 'P0001';
  end if;
  new.status := 'pending';
  new.review_note := '';
  new.reviewed_by := null;
  new.reviewed_at := null;
  return new;
end $$;
drop trigger if exists vl_verifications_before on public.vl_verifications;
create trigger vl_verifications_before before insert on public.vl_verifications
  for each row execute function public.vl_verifications_before();

create or replace function public.vl_verifications_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.vl_profiles set verification_status = 'pending'
    where id = new.user_id and verification_status <> 'verified';
  return null;
end $$;
drop trigger if exists vl_verifications_after on public.vl_verifications;
create trigger vl_verifications_after after insert on public.vl_verifications
  for each row execute function public.vl_verifications_after();
