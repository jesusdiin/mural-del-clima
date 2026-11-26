import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

const envSchema = z.object({
    VITE_SUPABASE_URL: z.url(),
    VITE_SUPABASE_ANON_KEY: z.string().min(1),
});

let client: SupabaseClient | null | undefined;

/**
 * Returns the Supabase client, or null when credentials are not configured.
 * Phase 1 does not require Supabase; callers must handle null.
 */
export function getSupabase(): SupabaseClient | null {
    if (client !== undefined) return client;
    const env = envSchema.safeParse(import.meta.env);
    client = env.success
        ? createClient(env.data.VITE_SUPABASE_URL, env.data.VITE_SUPABASE_ANON_KEY)
        : null;
    return client;
}
