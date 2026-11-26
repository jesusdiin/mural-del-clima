import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

/**
 * Creates a Drizzle client. In Workers this should be fed a Hyperdrive connection string
 * (phase 2); `prepare: false` is required by Supabase's transaction pooler.
 */
export function createDb(connectionString: string) {
    const sql = postgres(connectionString, { prepare: false, max: 1 });
    return drizzle(sql, { schema });
}
