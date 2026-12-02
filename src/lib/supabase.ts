import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { env } from './env';

export const supabase = createClient<Database>(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];
export type Profile = Tables<'profiles'>;

type Result<T> = { data: T; error: { message: string } | null };

/** Returns the rows, throwing the Supabase error so TanStack Query can surface it. */
export function unwrap<T>(result: Result<T>): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  if (result.data === null || result.data === undefined) throw new Error('No data returned');
  return result.data;
}

/** Like {@link unwrap} but for `.maybeSingle()`, where no row is a valid answer. */
export function unwrapMaybe<T>(result: Result<T>): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

/** For writes that don't return rows. */
export function check(result: { error: { message: string } | null }): void {
  if (result.error) throw new Error(result.error.message);
}
