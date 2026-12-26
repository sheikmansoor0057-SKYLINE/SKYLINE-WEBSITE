import { createClient, type SupabaseClient } from '@supabase/supabase-js';

declare global {
  // eslint-disable-next-line no-var
  var __skylineSupabaseAdmin: SupabaseClient | undefined;
}

/**
 * Returns true when server-only Supabase Postgres & Storage credentials are configured.
 * Falls back cleanly to local SQLite in dev when env vars are not yet populated.
 */
export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
      !process.env.SUPABASE_SERVICE_ROLE_KEY.includes('your_server_only')
  );
}

/**
 * Server-only Supabase admin client using the service_role key.
 * NEVER import this module into Client Components.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (typeof window !== 'undefined') {
    throw new Error('getSupabaseAdmin() must only be called on the server');
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Supabase environment variables are not configured');
  }

  if (!global.__skylineSupabaseAdmin) {
    global.__skylineSupabaseAdmin = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return global.__skylineSupabaseAdmin;
}

export function getSelfieBucket(): string {
  return process.env.SUPABASE_SELFIE_BUCKET || 'skyline-selfies';
}
