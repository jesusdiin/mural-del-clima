import { z } from 'zod';
import {
    canvasSchema,
    cardStateSchema,
    colorSchema,
    coordSchema,
    idSchema,
    LIMITS,
    participantNameSchema,
    participantSchema,
} from './domain';
import {
    connectionSchema,
    pointListSchema,
    STICKER_SCALE,
    stickerKindSchema,
    noteTextSchema,
    stickerSchema,
    strokeSchema,
    strokeSizeSchema,
    toolSchema,
} from './ink';

/**
 * Realtime protocol v1.
 * Every message carries `v` so the protocol can evolve without silent breakage.
 * Only the messages the prototype needs are defined; see docs/protocol.md for the roadmap.
 */
export const PROTOCOL_VERSION = 1;
const v = z.literal(PROTOCOL_VERSION);

// ---------- Client → Server ----------

export const clientMessageSchema = z.discriminatedUnion('type', [
    z.object({
        v,
        type: z.literal('room:hello'),
        name: participantNameSchema,
        color: colorSchema,
        /** Secret handed to the room creator; proves the facilitator role. */
        facilitatorKey: z.string().min(1).max(64).optional(),
    }),
    z.object({
        v,
        type: z.literal('batch:release'),
        batch: z.number().int().nonnegative().max(99),
    }),
    z.object({ v, type: z.literal('card:grab'), cardId: idSchema }),
    z.object({ v, type: z.literal('card:move'), cardId: idSchema, x: coordSchema, y: coordSchema }),
    z.object({
        v,
        type: z.literal('card:release'),
        cardId: idSchema,
        x: coordSchema,
        y: coordSchema,
        rotation: coordSchema,
    }),
    z.object({ v, type: z.literal('card:flip'), cardId: idSchema }),
    z.object({ v, type: z.literal('card:scale'), cardId: idSchema, scale: coordSchema }),
    z.object({ v, type: z.literal('card:rotate'), cardId: idSchema, rotation: coordSchema }),
    z.object({ v, type: z.literal('player:cursor'), x: coordSchema, y: coordSchema }),
    z.object({
        v,
        type: z.literal('sticker:add'),
        stickerId: idSchema,
        kind: stickerKindSchema,
        x: coordSchema,
        y: coordSchema,
        scale: z.number().min(STICKER_SCALE.min).max(STICKER_SCALE.max),
        rotation: coordSchema,
        text: noteTextSchema.optional(),
        color: colorSchema.optional(),
    }),
    z.object({ v, type: z.literal('sticker:text'), stickerId: idSchema, text: noteTextSchema }),
    z.object({ v, type: z.literal('canvas:set'), canvas: canvasSchema }),
    /** `final: false` while dragging (relayed only); `final: true` on drop (persisted, raised to top). */
    z.object({
        v,
        type: z.literal('sticker:move'),
        stickerId: idSchema,
        x: coordSchema,
        y: coordSchema,
        final: z.boolean(),
    }),
    z.object({ v, type: z.literal('sticker:remove'), stickerId: idSchema }),
    z.object({
        v,
        type: z.literal('sticker:transform'),
        stickerId: idSchema,
        scale: z.number().min(STICKER_SCALE.min).max(STICKER_SCALE.max),
        rotation: coordSchema,
    }),
    z.object({
        v,
        type: z.literal('drawing:start'),
        strokeId: idSchema,
        tool: toolSchema,
        color: colorSchema,
        size: strokeSizeSchema.optional(),
        x: z.number().int(),
        y: z.number().int(),
    }),
    z.object({
        v,
        type: z.literal('drawing:update'),
        strokeId: idSchema,
        points: pointListSchema(LIMITS.maxPointsPerMessage).min(2),
    }),
    z.object({ v, type: z.literal('drawing:end'), strokeId: idSchema }),
    z.object({ v, type: z.literal('drawing:remove'), strokeId: idSchema }),
    z.object({ v, type: z.literal('connection:remove'), connectionId: idSchema }),
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;
export type ClientMessageType = ClientMessage['type'];

// ---------- Server → Client ----------

export const errorCodeSchema = z.enum([
    'bad_message',
    'too_large',
    'rate_limited',
    'not_found',
    'locked',
    'not_owner',
    'room_full',
    'forbidden',
    'out_of_order',
    'limit_reached',
]);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const serverMessageSchema = z.discriminatedUnion('type', [
    z.object({
        v,
        type: z.literal('room:state'),
        seq: z.number().int(),
        selfId: idSchema,
        /** Only released cards: future batches never reach the client. */
        cards: z.array(cardStateSchema),
        participants: z.array(participantSchema),
        releasedBatches: z.number().int().nonnegative(),
        batchCount: z.number().int().nonnegative(),
        strokes: z.array(strokeSchema),
        connections: z.array(connectionSchema),
        stickers: z.array(stickerSchema),
        canvas: canvasSchema.optional(),
    }),
    z.object({ v, type: z.literal('canvas:updated'), canvas: canvasSchema, by: idSchema }),
    z.object({ v, type: z.literal('sticker:updated'), sticker: stickerSchema }),
    z.object({ v, type: z.literal('sticker:removed'), stickerId: idSchema, by: idSchema }),
    // Ink, live (sent to the others only): the stroke being drawn.
    z.object({
        v,
        type: z.literal('drawing:started'),
        strokeId: idSchema,
        by: idSchema,
        tool: toolSchema,
        color: colorSchema,
        size: strokeSizeSchema.optional(),
        x: z.number().int(),
        y: z.number().int(),
    }),
    z.object({
        v,
        type: z.literal('drawing:updated'),
        strokeId: idSchema,
        points: pointListSchema(LIMITS.maxPointsPerMessage),
    }),
    // Ink, authoritative (sent to everyone).
    z.object({ v, type: z.literal('drawing:committed'), stroke: strokeSchema }),
    z.object({ v, type: z.literal('drawing:discarded'), strokeId: idSchema }),
    z.object({ v, type: z.literal('drawing:removed'), strokeId: idSchema, by: idSchema }),
    z.object({
        v,
        type: z.literal('connection:created'),
        connection: connectionSchema,
        /** The stroke that became this arrow, so clients can swap one for the other. */
        fromStroke: idSchema,
    }),
    z.object({
        v,
        type: z.literal('connection:removed'),
        connectionId: idSchema,
        by: idSchema,
    }),
    z.object({
        v,
        type: z.literal('batch:released'),
        seq: z.number().int(),
        batch: z.number().int().nonnegative(),
        cards: z.array(cardStateSchema),
    }),
    z.object({
        v,
        type: z.literal('room:presence'),
        event: z.enum(['joined', 'left', 'updated']),
        participant: participantSchema,
    }),
    z.object({
        v,
        type: z.literal('card:updated'),
        seq: z.number().int(),
        by: idSchema,
        card: cardStateSchema,
    }),
    z.object({ v, type: z.literal('player:cursor'), id: idSchema, x: coordSchema, y: coordSchema }),
    z.object({
        v,
        type: z.literal('error'),
        code: errorCodeSchema,
        ref: z.string().max(64).optional(),
    }),
]);
export type ServerMessage = z.infer<typeof serverMessageSchema>;
export type ServerMessageOf<T extends ServerMessage['type']> = Extract<ServerMessage, { type: T }>;

type WithoutVersion<T> = T extends unknown ? Omit<T, 'v'> : never;

/** Builds a client message with the current protocol version filled in. */
export function clientMsg(body: WithoutVersion<ClientMessage>): ClientMessage {
    return { v: PROTOCOL_VERSION, ...body } as ClientMessage;
}

export function parseJson(raw: string): unknown {
    try {
        return JSON.parse(raw) as unknown;
    } catch {
        return undefined;
    }
}
