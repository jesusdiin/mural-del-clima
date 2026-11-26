import { defineConfig } from 'drizzle-kit';

// `db:generate` works offline; `db:migrate` needs DATABASE_URL (see .env.example).
export default defineConfig({
    dialect: 'postgresql',
    schema: './src/db/schema.ts',
    out: './drizzle',
    dbCredentials: { url: process.env.DATABASE_URL ?? '' },
    strict: true,
});
