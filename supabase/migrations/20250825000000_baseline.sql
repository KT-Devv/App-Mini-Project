-- StudySphere baseline schema.
--
-- Recreated from the production backup taken on 2025-08-25 (project hewajhfrdcjsklvluike),
-- so a fresh Supabase project ends up with exactly the schema the old database had.
-- Fixes and additions live in later migrations; keep this file a faithful copy.
--
-- If you restore that backup into a project instead of starting empty, the schema already
-- exists: mark this migration as applied rather than running it:
--   supabase migration repair --status applied 20250825000000

create extension if not exists "uuid-ossp" with schema extensions;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid not null primary key references auth.users (id),
  username text not null unique,
  email text not null unique,
  avatar_url text,
  created_at timestamptz not null default timezone('utc', now())
);

create table public.chat_rooms (
  id uuid not null default gen_random_uuid() primary key,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  is_active boolean default true
);

create table public.chat_room_members (
  id uuid not null default gen_random_uuid() primary key,
  room_id uuid not null references public.chat_rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'moderator', 'member')),
  joined_at timestamptz not null default now(),
  unique (room_id, user_id)
);

create table public.chat_messages (
  id uuid not null default gen_random_uuid() primary key,
  room_id uuid references public.chat_rooms (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now(),
  message_type text default 'text' check (message_type in ('text', 'file', 'image')),
  file_url text,
  file_name text,
  file_type text,
  file_size bigint
);

create table public.chat_files (
  id uuid not null default gen_random_uuid() primary key,
  message_id uuid not null references public.chat_messages (id) on delete cascade,
  file_url text not null,
  file_name text not null,
  file_type text not null,
  file_size bigint not null,
  uploaded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.chat_room_invitations (
  id uuid not null default gen_random_uuid() primary key,
  room_id uuid not null references public.chat_rooms (id) on delete cascade,
  invited_by uuid not null references auth.users (id) on delete cascade,
  invited_user uuid references auth.users (id) on delete cascade,
  invitation_code text unique,
  email text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  constraint check_invited_user_or_email check (
    (invited_user is not null and email is null) or (invited_user is null and email is not null)
  )
);

create table public.personal_files (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  file_url text not null,
  file_name text not null,
  file_type text not null,
  file_size bigint not null,
  original_name text not null,
  description text,
  tags text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.file_shares (
  id uuid not null default gen_random_uuid() primary key,
  file_id uuid not null references public.personal_files (id) on delete cascade,
  chat_room_id uuid not null references public.chat_rooms (id) on delete cascade,
  shared_by uuid not null references auth.users (id),
  shared_at timestamptz not null default now(),
  message_id uuid references public.chat_messages (id) on delete cascade,
  unique (file_id, chat_room_id)
);

create table public.file_ai_shares (
  id uuid not null default gen_random_uuid() primary key,
  file_id uuid not null references public.personal_files (id) on delete cascade,
  user_id uuid not null references auth.users (id),
  shared_at timestamptz not null default now(),
  ai_session_id text,
  purpose text,
  unique (file_id, user_id, ai_session_id)
);

create table public.friends (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  friend_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  unique (user_id, friend_id)
);

create table public.notifications (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null references auth.users (id),
  title text not null,
  message text not null,
  type text not null default 'general',
  is_read boolean not null default false,
  related_id uuid,
  created_at timestamptz not null default now()
);

create table public.resources (
  id uuid not null default extensions.uuid_generate_v4() primary key,
  title text not null,
  description text,
  subject text not null,
  file_url text not null,
  file_type text not null,
  uploaded_by uuid references public.profiles (id) on delete cascade,
  size integer not null,
  downloads integer default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create table public.resource_tags (
  resource_id uuid not null references public.resources (id) on delete cascade,
  tag text not null,
  primary key (resource_id, tag)
);

create table public.study_sessions (
  id uuid not null default extensions.uuid_generate_v4() primary key,
  title text not null,
  description text,
  subject text not null,
  host_id uuid references public.profiles (id) on delete cascade,
  start_time timestamptz not null,
  end_time timestamptz,
  is_active boolean default true,
  created_at timestamptz not null default timezone('utc', now()),
  created_by uuid,
  scheduled_for timestamptz,
  max_participants integer
);

create table public.session_participants (
  session_id uuid not null references public.study_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default timezone('utc', now()),
  primary key (session_id, user_id)
);

create index idx_file_ai_shares_file_id on public.file_ai_shares (file_id);
create index idx_file_shares_chat_room_id on public.file_shares (chat_room_id);
create index idx_file_shares_file_id on public.file_shares (file_id);
create index idx_personal_files_created_at on public.personal_files (created_at);
create index idx_personal_files_user_id on public.personal_files (user_id);

-- Realtime sends full old rows for these tables.
alter table public.chat_files replica identity full;
alter table public.chat_messages replica identity full;
alter table public.chat_room_invitations replica identity full;
alter table public.chat_room_members replica identity full;
alter table public.chat_rooms replica identity full;
alter table public.file_ai_shares replica identity full;
alter table public.file_shares replica identity full;
alter table public.friends replica identity full;
alter table public.notifications replica identity full;
alter table public.personal_files replica identity full;

-- ---------------------------------------------------------------------------
-- Functions and triggers
-- ---------------------------------------------------------------------------

create function public.is_room_member(room_uuid uuid, user_uuid uuid)
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from public.chat_room_members
    where room_id = room_uuid and user_id = user_uuid
  );
$$;

create function public.is_room_admin_or_moderator(room_uuid uuid, user_uuid uuid)
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from public.chat_room_members
    where room_id = room_uuid and user_id = user_uuid and role in ('admin', 'moderator')
  );
$$;

create function public.add_room_creator_as_admin()
returns trigger language plpgsql security definer as $$
begin
  insert into public.chat_room_members (room_id, user_id, role)
  values (new.id, new.created_by, 'admin');
  return new;
end;
$$;

create trigger on_chat_room_created
  after insert on public.chat_rooms
  for each row when (new.created_by is not null)
  execute function public.add_room_creator_as_admin();

create function public.format_file_size(bytes bigint)
returns text language sql immutable as $$
  select case
    when bytes < 1024 then bytes::text || ' B'
    when bytes < 1048576 then (bytes / 1024.0)::numeric(10,1)::text || ' KB'
    when bytes < 1073741824 then (bytes / 1048576.0)::numeric(10,1)::text || ' MB'
    else (bytes / 1073741824.0)::numeric(10,1)::text || ' GB'
  end;
$$;

create function public.get_file_share_info(file_uuid uuid, room_uuid uuid)
returns table (share_id uuid, shared_by uuid, shared_at timestamptz, message_id uuid)
language sql stable security definer as $$
  select fs.id, fs.shared_by, fs.shared_at, fs.message_id
  from public.file_shares fs
  where fs.file_id = file_uuid and fs.chat_room_id = room_uuid
  limit 1;
$$;

create function public.get_message_file_info(message_uuid uuid)
returns table (file_url text, file_name text, file_type text, file_size bigint)
language sql stable security definer as $$
  select cf.file_url, cf.file_name, cf.file_type, cf.file_size
  from public.chat_files cf
  where cf.message_id = message_uuid
  limit 1;
$$;

create function public.get_unread_notification_count(target_user_id uuid)
returns integer language plpgsql security definer as $$
begin
  return (
    select count(*)::integer
    from public.notifications
    where user_id = target_user_id and is_read = false
  );
end;
$$;

create function public.get_user_file_stats(user_uuid uuid)
returns table (total_files bigint, total_size bigint, file_types text[], recent_uploads bigint)
language sql stable security definer as $$
  select
    count(*) as total_files,
    coalesce(sum(file_size), 0) as total_size,
    array_agg(distinct file_type) as file_types,
    count(*) filter (where created_at > now() - interval '7 days') as recent_uploads
  from public.personal_files
  where user_id = user_uuid;
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.chat_files enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_room_invitations enable row level security;
alter table public.chat_room_members enable row level security;
alter table public.chat_rooms enable row level security;
alter table public.file_ai_shares enable row level security;
alter table public.file_shares enable row level security;
alter table public.friends enable row level security;
alter table public.notifications enable row level security;
alter table public.personal_files enable row level security;
alter table public.profiles enable row level security;
alter table public.resource_tags enable row level security;
alter table public.resources enable row level security;
alter table public.session_participants enable row level security;
alter table public.study_sessions enable row level security;

-- profiles
create policy "Public profiles are viewable by everyone" on public.profiles for select using (true);
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);

-- chat_rooms
create policy "Authenticated users can create chat rooms" on public.chat_rooms for insert with check (auth.uid() = created_by);
create policy "Room creators can update their rooms" on public.chat_rooms for update using (auth.uid() = created_by);
create policy "Users can view rooms they are members of" on public.chat_rooms for select using (public.is_room_member(id, auth.uid()));

-- chat_room_members
create policy "Room admins can manage all members" on public.chat_room_members using (public.is_room_admin_or_moderator(room_id, auth.uid()));
create policy "Users can insert themselves as members" on public.chat_room_members for insert with check (auth.uid() = user_id);
create policy "Users can view their own memberships" on public.chat_room_members for select using (auth.uid() = user_id);

-- chat_messages
create policy "Authenticated users can send messages" on public.chat_messages for insert with check (auth.uid() = user_id);
create policy "Users can insert messages in their rooms" on public.chat_messages for insert with check (public.is_room_member(room_id, auth.uid()));
create policy "Users can view messages from their rooms" on public.chat_messages for select using (public.is_room_member(room_id, auth.uid()));

-- chat_files
create policy "Users can upload files to their chat rooms" on public.chat_files for insert with check (
  auth.uid() = uploaded_by and exists (
    select 1 from public.chat_messages cm
    join public.chat_room_members crm on cm.room_id = crm.room_id
    where cm.id = chat_files.message_id and crm.user_id = auth.uid()
  )
);
create policy "Users can view files from their chat rooms" on public.chat_files for select using (
  exists (
    select 1 from public.chat_messages cm
    join public.chat_room_members crm on cm.room_id = crm.room_id
    where cm.id = chat_files.message_id and crm.user_id = auth.uid()
  )
);

-- chat_room_invitations (the insert check below is copied as it was, bug included; fixed in v2)
create policy "Room members can create invitations" on public.chat_room_invitations for insert with check (
  auth.uid() = invited_by and exists (
    select 1 from public.chat_room_members crm
    where crm.room_id = crm.room_id and crm.user_id = auth.uid()
  )
);
create policy "Users can view relevant invitations" on public.chat_room_invitations for select using (
  auth.uid() = invited_by or auth.uid() = invited_user or exists (
    select 1 from public.chat_room_members crm
    where crm.room_id = chat_room_invitations.room_id and crm.user_id = auth.uid()
  )
);

-- personal_files
create policy "Users can view their own files" on public.personal_files for select using (auth.uid() = user_id);
create policy "Users can insert their own files" on public.personal_files for insert with check (auth.uid() = user_id);
create policy "Users can update their own files" on public.personal_files for update using (auth.uid() = user_id);
create policy "Users can delete their own files" on public.personal_files for delete using (auth.uid() = user_id);

-- file_shares
create policy "Users can share their own files" on public.file_shares for insert with check (
  auth.uid() = shared_by and exists (
    select 1 from public.personal_files pf where pf.id = file_shares.file_id and pf.user_id = auth.uid()
  )
);
create policy "Users can view file shares in their chat rooms" on public.file_shares for select using (
  exists (
    select 1 from public.chat_room_members crm
    where crm.room_id = file_shares.chat_room_id and crm.user_id = auth.uid()
  )
);
create policy "Users can delete their own file shares" on public.file_shares for delete using (auth.uid() = shared_by);

-- file_ai_shares
create policy "Users can share their own files with AI" on public.file_ai_shares for insert with check (
  auth.uid() = user_id and exists (
    select 1 from public.personal_files pf where pf.id = file_ai_shares.file_id and pf.user_id = auth.uid()
  )
);
create policy "Users can view their own AI file shares" on public.file_ai_shares for select using (auth.uid() = user_id);
create policy "Users can delete their own AI file shares" on public.file_ai_shares for delete using (auth.uid() = user_id);

-- friends
create policy "Users can create friend requests" on public.friends for insert with check (auth.uid() = user_id);
create policy "Users can view their own friendships" on public.friends for select using (auth.uid() = user_id or auth.uid() = friend_id);
create policy "Users can update their own friend requests" on public.friends for update using (auth.uid() = user_id or auth.uid() = friend_id);

-- notifications
create policy "Users can view their own notifications" on public.notifications for select using (auth.uid() = user_id);
create policy "Users can insert their own notifications" on public.notifications for insert with check (auth.uid() = user_id);
create policy "Users can update their own notifications" on public.notifications for update using (auth.uid() = user_id);

-- resources
create policy "Resources are viewable by everyone" on public.resources for select using (true);
create policy "Users can upload resources" on public.resources for insert with check (auth.uid() = uploaded_by);
create policy "Users can update their resources" on public.resources for update using (auth.uid() = uploaded_by);

-- resource_tags
create policy "Resource tags are viewable by everyone" on public.resource_tags for select using (true);
create policy "Users can add tags to their resources" on public.resource_tags for insert with check (
  exists (
    select 1 from public.resources
    where resources.id = resource_tags.resource_id and resources.uploaded_by = auth.uid()
  )
);

-- study_sessions
create policy "Study sessions are viewable by everyone" on public.study_sessions for select using (true);
create policy "Users can view all study sessions" on public.study_sessions for select using (true);
create policy "Users can create study sessions" on public.study_sessions for insert with check (auth.uid() = created_by);
create policy "Hosts can update their sessions" on public.study_sessions for update using (auth.uid() = host_id);
create policy "Users can update their own study sessions" on public.study_sessions for update using (auth.uid() = created_by);
create policy "Users can delete their own study sessions" on public.study_sessions for delete using (auth.uid() = created_by);

-- session_participants
create policy "Users can view session participants" on public.session_participants for select using (true);
create policy "Users can join sessions" on public.session_participants for insert with check (auth.uid() = user_id);
create policy "Users can leave sessions" on public.session_participants for delete using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Storage: the public `uploads` bucket (10 MB limit)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'uploads', 'uploads', true, 10485760,
  array[
    'image/*',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
on conflict (id) do nothing;

create policy "Allow authenticated users to upload files" on storage.objects for insert
  with check (bucket_id = 'uploads' and auth.role() = 'authenticated');
create policy "Allow authenticated users to view files" on storage.objects for select
  using (bucket_id = 'uploads' and auth.role() = 'authenticated');
create policy "Allow users to delete their own files" on storage.objects for delete
  using (bucket_id = 'uploads' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "Allow users to update their own files" on storage.objects for update
  using (bucket_id = 'uploads' and auth.uid()::text = (storage.foldername(name))[1]);

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table
  public.chat_files,
  public.chat_messages,
  public.chat_room_invitations,
  public.chat_room_members,
  public.chat_rooms,
  public.file_ai_shares,
  public.file_shares,
  public.friends,
  public.notifications,
  public.personal_files;
