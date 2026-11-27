import { relations } from 'drizzle-orm';
import {
    index,
    integer,
    jsonb,
    pgEnum,
    pgTable,
    text,
    timestamp,
    uniqueIndex,
    uuid,
} from 'drizzle-orm/pg-core';

/**
 * Persistent model (Supabase Postgres). Phase 1 only defines the core tables so the
 * realtime model has somewhere to land later; the Worker does not query them yet.
 * `user_id` references auth.users (managed by Supabase Auth), kept as a plain uuid here.
 *
 * Every table has RLS enabled and, for now, no policies: the anon/authenticated roles that
 * the Supabase Data API uses can't read or write anything. Only the backend (postgres role,
 * which bypasses RLS) will access these tables. Add policies when the client needs access.
 */

export const sessionStatus = pgEnum('session_status', ['draft', 'live', 'paused', 'finished']);
export const participantRole = pgEnum('participant_role', ['facilitator', 'participant']);

export const muralTemplates = pgTable('mural_templates', {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    version: integer('version').notNull().default(1),
    /** Card content and batches, validated by `muralTemplateSchema` in @mural/shared. */
    definition: jsonb('definition').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export const sessions = pgTable(
    'sessions',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        code: text('code').notNull(),
        templateId: text('template_id')
            .notNull()
            .references(() => muralTemplates.id),
        status: sessionStatus('status').notNull().default('draft'),
        createdBy: uuid('created_by').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        expiresAt: timestamp('expires_at', { withTimezone: true }),
    },
    (t) => [
        uniqueIndex('sessions_code_idx').on(t.code),
        // Postgres doesn't index foreign keys automatically.
        index('sessions_template_idx').on(t.templateId),
    ],
).enableRLS();

export const sessionParticipants = pgTable(
    'session_participants',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        sessionId: uuid('session_id')
            .notNull()
            .references(() => sessions.id, { onDelete: 'cascade' }),
        userId: uuid('user_id'),
        displayName: text('display_name').notNull(),
        role: participantRole('role').notNull().default('participant'),
        /** Avatar customisation; shape owned by the avatar feature (phase 2). */
        avatar: jsonb('avatar'),
        joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index('session_participants_session_idx').on(t.sessionId)],
).enableRLS();

/** Periodic copies of the authoritative room state (cards, connections, drawings). */
export const sessionSnapshots = pgTable(
    'session_snapshots',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        sessionId: uuid('session_id')
            .notNull()
            .references(() => sessions.id, { onDelete: 'cascade' }),
        seq: integer('seq').notNull(),
        protocolVersion: integer('protocol_version').notNull(),
        state: jsonb('state').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index('session_snapshots_session_idx').on(t.sessionId, t.seq)],
).enableRLS();

export const sessionsRelations = relations(sessions, ({ one, many }) => ({
    template: one(muralTemplates, {
        fields: [sessions.templateId],
        references: [muralTemplates.id],
    }),
    participants: many(sessionParticipants),
    snapshots: many(sessionSnapshots),
}));
