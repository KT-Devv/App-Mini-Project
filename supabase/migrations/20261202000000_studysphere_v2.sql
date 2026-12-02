-- StudySphere v2: fixes and additions on top of the 2025-08-25 baseline.
-- Written to be re-runnable, and to work both on a fresh project and on one restored from the backup.

-- ---------------------------------------------------------------------------
-- Pin search_path on every SECURITY DEFINER function (they all use schema-qualified names).
-- ---------------------------------------------------------------------------
alter function public.is_room_member(uuid, uuid) set search_path = '';
alter function public.is_room_admin_or_moderator(uuid, uuid) set search_path = '';
alter function public.add_room_creator_as_admin() set search_path = '';
alter function public.get_file_share_info(uuid, uuid) set search_path = '';
alter function public.get_message_file_info(uuid) set search_path = '';
alter function public.get_unread_notification_count(uuid) set search_path = '';
alter function public.get_user_file_stats(uuid) set search_path = '';

-- Leftover from the old project: an overload that writes to a table that never existed.
drop function if exists public.add_room_creator_as_admin(bigint);

-- ---------------------------------------------------------------------------
-- Profiles: create one automatically at sign-up (the create-profile Edge Function stays as a fallback).
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'user'
  );
  candidate text := base;
begin
  if new.email is null then
    return new; -- phone or anonymous sign-ups: the app creates the profile later
  end if;
  if exists (select 1 from public.profiles where username = candidate) then
    candidate := base || '_' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;
  insert into public.profiles (id, username, email)
  values (new.id, candidate, new.email)
  on conflict do nothing;
  return new;
exception when others then
  -- Never block a sign-up because of the profile row.
  raise warning 'handle_new_user failed for %: %', new.id, sqlerrm;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Chat rooms and membership
-- ---------------------------------------------------------------------------

-- Signed-in users can discover active rooms (anyone could already join any room by id).
-- This also lets `insert ... returning` succeed for the room creator.
drop policy if exists "Signed-in users can browse active rooms" on public.chat_rooms;
create policy "Signed-in users can browse active rooms" on public.chat_rooms
  for select to authenticated using (is_active is true);

-- The old policy let anyone add themselves to any room with any role, including admin.
-- Self-joins are plain members; the room-creator trigger and room admins grant higher roles.
drop policy if exists "Users can insert themselves as members" on public.chat_room_members;
create policy "Users can insert themselves as members" on public.chat_room_members
  for insert to authenticated with check (auth.uid() = user_id and role = 'member');

-- The old "Authenticated users can send messages" policy only checked the sender, and because
-- permissive policies are OR'ed it let anyone post into any room. Require both.
drop policy if exists "Authenticated users can send messages" on public.chat_messages;
drop policy if exists "Users can insert messages in their rooms" on public.chat_messages;
create policy "Users can insert messages in their rooms" on public.chat_messages
  for insert to authenticated with check (
    auth.uid() = user_id and public.is_room_member(room_id, auth.uid())
  );

-- Members can see who else is in their rooms.
drop policy if exists "Members can view fellow members" on public.chat_room_members;
create policy "Members can view fellow members" on public.chat_room_members
  for select to authenticated using (public.is_room_member(room_id, auth.uid()));

-- Members can leave a room.
drop policy if exists "Users can leave rooms" on public.chat_room_members;
create policy "Users can leave rooms" on public.chat_room_members
  for delete to authenticated using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Invitations
-- ---------------------------------------------------------------------------

-- Shareable links carry neither a user nor an email; only forbid setting both.
alter table public.chat_room_invitations drop constraint if exists check_invited_user_or_email;
alter table public.chat_room_invitations drop constraint if exists chat_room_invitations_target_check;
alter table public.chat_room_invitations
  add constraint chat_room_invitations_target_check check (invited_user is null or email is null);

-- The old check compared crm.room_id with itself, so a member of any room could invite to every room.
drop policy if exists "Room members can create invitations" on public.chat_room_invitations;
create policy "Room members can create invitations" on public.chat_room_invitations
  for insert to authenticated with check (
    auth.uid() = invited_by and public.is_room_member(room_id, auth.uid())
  );

-- The invitee (or the inviter) can mark an invitation accepted or declined.
drop policy if exists "Invitees can respond to invitations" on public.chat_room_invitations;
create policy "Invitees can respond to invitations" on public.chat_room_invitations
  for update to authenticated using (
    auth.uid() = invited_user
    or auth.uid() = invited_by
    or (email is not null and lower(email) = lower(auth.jwt() ->> 'email'))
  );

-- Look up one invitation by its code without exposing every code to every user.
create or replace function public.get_invitation_by_code(code text)
returns setof public.chat_room_invitations
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.chat_room_invitations where invitation_code = code limit 1;
$$;

revoke all on function public.get_invitation_by_code(text) from public, anon;
grant execute on function public.get_invitation_by_code(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Friends and notifications
-- ---------------------------------------------------------------------------

drop policy if exists "Users can remove friendships" on public.friends;
create policy "Users can remove friendships" on public.friends
  for delete to authenticated using (auth.uid() = user_id or auth.uid() = friend_id);

-- Mentions, room invitations and friend requests notify someone else.
drop policy if exists "Users can notify others about app events" on public.notifications;
create policy "Users can notify others about app events" on public.notifications
  for insert to authenticated with check (type in ('mention', 'invitation', 'friend_request'));

drop policy if exists "Users can delete their own notifications" on public.notifications;
create policy "Users can delete their own notifications" on public.notifications
  for delete to authenticated using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Resources
-- ---------------------------------------------------------------------------

drop policy if exists "Users can delete their resources" on public.resources;
create policy "Users can delete their resources" on public.resources
  for delete to authenticated using (auth.uid() = uploaded_by);

-- Atomic download counter (the old client did read-modify-write and lost counts).
create or replace function public.increment_resource_downloads(resource_uuid uuid)
returns integer
language sql
security definer
set search_path = ''
as $$
  update public.resources
     set downloads = coalesce(downloads, 0) + 1
   where id = resource_uuid
  returning downloads;
$$;

revoke all on function public.increment_resource_downloads(uuid) from public, anon;
grant execute on function public.increment_resource_downloads(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------

-- Accept the text formats the assistant reads (Markdown, CSV, ...) and spreadsheets.
update storage.buckets
   set allowed_mime_types = array[
     'image/*',
     'text/*',
     'application/pdf',
     'application/msword',
     'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
     'application/vnd.ms-powerpoint',
     'application/vnd.openxmlformats-officedocument.presentationml.presentation',
     'application/vnd.ms-excel',
     'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
   ]
 where id = 'uploads';

-- Uploaders own their objects wherever the path puts the user id.
drop policy if exists "Allow users to delete their own files" on storage.objects;
create policy "Allow users to delete their own files" on storage.objects for delete
  using (bucket_id = 'uploads' and owner_id = auth.uid()::text);
drop policy if exists "Allow users to update their own files" on storage.objects;
create policy "Allow users to update their own files" on storage.objects for update
  using (bucket_id = 'uploads' and owner_id = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- Realtime for every table the app subscribes to
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'chat_messages', 'chat_rooms', 'chat_room_members', 'chat_room_invitations',
    'study_sessions', 'session_participants', 'notifications', 'friends', 'resources'
  ]
  loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
