-- Rules that were changed by hand in the live database on 2026-12-25. Each line also works once the daily copy in
-- supabase/schema/schema.sql has them; this file can go then.

-- Only somebody who is signed in may export or delete, and only for themselves.
revoke execute on function public.delete_user_account(uuid), public.delete_user_data(uuid), public.export_user_data(uuid) from public, anon;

-- A new friendship is a request, and only the person who received it can accept it.
alter policy "Users can send friend requests" on public.friendships
  with check (user_id = (select auth.uid()) and status = 'pending');
alter policy "Users can update friendship status" on public.friendships
  using (friend_id = (select auth.uid())) with check (friend_id = (select auth.uid()));
revoke update on public.friendships from anon, authenticated;
grant update (status) on public.friendships to authenticated;

-- People can change their own profile. The old rule compared the row's own id.
alter policy "Users can update their own profile" on public.user_profiles
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- People can delete their own connection and hours.
drop policy if exists "Users can delete own spotify connection" on public.spotify_connections;
create policy "Users can delete own spotify connection" on public.spotify_connections
  for delete to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users can delete own artist listening stats" on public.artist_listening_stats;
create policy "Users can delete own artist listening stats" on public.artist_listening_stats
  for delete to authenticated using (user_id = (select auth.uid()));

-- Profiles are for people who are signed in.
alter policy "Users can view all public profiles" on public.user_profiles to authenticated;

-- "Everyone" means everyone who is signed in: they can read those lists, and nobody else can.
do $$ declare t text; begin
  foreach t in array array['public.snapshots', 'ranking_storage.artist_metadata', 'ranking_storage.artist_observations',
    'ranking_storage.track_metadata', 'ranking_storage.track_observations', 'ranking_storage.album_metadata', 'ranking_storage.album_observations'] loop
    execute format('drop policy if exists "Signed-in users can view lists shared with everyone" on %s', t);
    execute format('create policy "Signed-in users can view lists shared with everyone" on %s for select to authenticated
      using (user_id in (select p.user_id from public.user_profiles p where p.stats_visibility = ''public''))', t);
  end loop;
end $$;
CREATE OR REPLACE FUNCTION public.can_view_user_stats(p_target_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  viewer_id uuid := auth.uid();
  visibility text;
begin
  if p_target_user_id is null or viewer_id is null then
    return false;
  end if;

  if viewer_id = p_target_user_id then
    return true;
  end if;

  select up.stats_visibility
  into visibility
  from public.user_profiles up
  where up.user_id = p_target_user_id;

  if visibility is null then
    return false;
  end if;

  if visibility = 'public' then
    return true;
  end if;

  if visibility = 'followers' then
    if viewer_id is null then
      return false;
    end if;
    return public.check_friendship_status(viewer_id, p_target_user_id);
  end if;

  return false;
end;
$function$;

-- 2026-12-26: a profile for whoever signs in for the first time. The old function wrote to a column that is not there, and nobody new could join.
create or replace function public.create_user_profile_on_signup() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_name text := coalesce(nullif(btrim(new.raw_user_meta_data->>'name'), ''), nullif(btrim(new.raw_user_meta_data->>'full_name'), ''), 'User');
begin
  insert into public.user_profiles (user_id, display_name, discriminator) values (new.id, v_name, public.generate_discriminator(v_name));
  return new;
end $$;
