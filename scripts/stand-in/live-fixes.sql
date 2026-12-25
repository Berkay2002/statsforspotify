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
