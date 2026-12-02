# Legacy migrations (not applied)

These are the original migrations from the Lovable-era project. They never described the full
database: several tables were created by hand in the dashboard, and the first file alters tables
that don't exist yet, so `supabase db push` fails on a fresh project.

They are kept only for history. The schema now starts from
`supabase/migrations/20250825000000_baseline.sql`, recreated from the 2025-08-25 production backup.
