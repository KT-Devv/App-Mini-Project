-- StudySphere v2: additive changes only. Safe to run on the existing database.

-- Atomic download counter (the old client did read-modify-write and lost counts).
create or replace function public.increment_resource_downloads(resource_uuid uuid)
returns integer
language sql
security definer
set search_path = public
as $$
  update public.resources
     set downloads = coalesce(downloads, 0) + 1
   where id = resource_uuid
  returning downloads;
$$;

revoke all on function public.increment_resource_downloads(uuid) from public;
grant execute on function public.increment_resource_downloads(uuid) to authenticated;

-- Make sure live updates fire for the tables the new UI subscribes to.
do $$
declare t text;
begin
  foreach t in array array['chat_messages','chat_rooms','chat_room_members','study_sessions','session_participants','notifications','friends','resources']
  loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
