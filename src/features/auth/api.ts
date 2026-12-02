import { supabase } from '@/lib/supabase';

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  check(error);
}

/** Returns true when the project requires email confirmation before sign-in. */
export async function signUp(email: string, password: string, username: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { username }, emailRedirectTo: `${window.location.origin}/` },
  });
  check(error);
  return !data.session;
}

export async function sendPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  check(error);
}

export async function updatePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  check(error);
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  check(error);
}
