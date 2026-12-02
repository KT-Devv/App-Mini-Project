# Setting up the database

The original Supabase project (`hewajhfrdcjsklvluike`) has been deleted. What survives is the
dashboard backup from **25 August 2025** (`db_cluster-25-08-2025@03-02-25.backup.gz`). It holds a
handful of rows: 3 users, 2 profiles, 3 rooms, 3 messages, 3 study sessions, 1 resource,
4 notifications and 1 friend link. The storage export (`hewajhfrdcjsklvluike.storage.zip`) is
empty, so there are no uploaded files to bring back.

Both options below end with the same schema: `20250825000000_baseline.sql` (the backup's schema)
plus `20261202000000_studysphere_v2.sql` (fixes).

Start by creating a new project at https://supabase.com/dashboard and noting its project ref and
database password.

## Option A: start empty (simplest)

```bash
npx supabase link --project-ref <new-ref>
npx supabase db push
```

## Option B: bring back the old users and data

You need `psql` **17.6 or newer**, because the dump uses the `\restrict` command. Get the
connection string from **Project Settings → Database → Connection string → Session pooler**.

```bash
gunzip -k "db_cluster-25-08-2025@03-02-25.backup.gz"
psql -d "<session pooler connection string>" -f "db_cluster-25-08-2025@03-02-25.backup"
```

Errors about roles, schemas or extensions that already exist are expected. Supabase creates
those itself. The `public` tables, their rows and the `auth.users` accounts are what matter.

The backup also brings its old migration history. Tell the CLI to forget those entries and treat
the baseline as already applied, then push v2:

```bash
npx supabase link --project-ref <new-ref>
npx supabase migration repair --status reverted 20250614050455 20250614072148 20250614080357 20250614082904 20250614084135 20250614085040
npx supabase migration repair --status applied 20250825000000
npx supabase db push        # applies only 20261202000000_studysphere_v2.sql
```

Restored users keep their passwords. The new project has new API keys, so update `.env` and
redeploy the Edge Functions (see the README).

## After either option

```bash
npm run db:types            # regenerate src/lib/database.types.ts from the live schema
```

## What v2 changes

- **Security fixes**
  - Anyone could post into any room. Posting now requires room membership.
  - Anyone could add themselves to any room as an admin. Self-joins now get the plain member role.
  - Any member of one room could create invites for every room.
  - Security-definer functions now have a pinned `search_path`.
- **App features that the old policies silently blocked**
  - Shareable invite links, and opening one before joining (`get_invitation_by_code`).
  - Leaving a room and seeing fellow members.
  - Accepting invites and removing friends.
  - Notifying other users about mentions, invites and friend requests.
  - Deleting your own resources and storage files.
- **Additions**
  - A profile is created automatically at sign-up.
  - An atomic download counter.
  - Markdown, CSV and spreadsheet uploads.
  - Realtime on every table the app listens to.

The old migration files are kept in `supabase/legacy-migrations/` for history only.
