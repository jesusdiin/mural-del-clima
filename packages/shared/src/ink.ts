import { z } from 'zod';
import { colorSchema, idSchema, LIMITS } from './domain';

export const toolSchema = z.enum(['crayon', 'marker', 'pen', 'highlighter', 'brush']);

/** Stroke thickness multiplier chosen in the toolbar. */
export const strokeSizeSchema = z.number().min(0.25).max(4);
export type Tool = z.infer<typeof toolSchema>;

/** Integer world coordinates, flattened as [x0, y0, x1, y1, …]. */
const coordIntSchema = z.number().int().min(-100_000).max(100_000);

export const pointListSchema = (maxPoints: number) =>
    z
        .array(coordIntSchema)
        .max(maxPoints * 2)
        .refine((list) => list.length % 2 === 0, 'points must come in x,y pairs');

export const strokeSchema = z.object({
    id: idSchema,
    by: idSchema,
    tool: toolSchema,
    color: colorSchema,
    points: pointListSchema(LIMITS.maxStrokePoints),
    size: strokeSizeSchema.optional(),
    /** Layer order among strokes and stickers (server-assigned on commit). Cards are always above. */
    z: z.number().int().nonnegative().optional(),
});
export type Stroke = z.infer<typeof strokeSchema>;

/** A directed causal link between two cards: from → to. */
export const connectionSchema = z.object({
    id: idSchema,
    by: idSchema,
    from: idSchema,
    to: idSchema,
    color: colorSchema,
});
export type Connection = z.infer<typeof connectionSchema>;

export function pointCount(points: readonly number[]): number {
    return points.length / 2;
}

/** Catalogue id of a sticker image (the front owns the catalogue). */
export const stickerKindSchema = z.string().regex(/^[a-z0-9-]{1,60}$/);

export const STICKER_SCALE = { min: 0.25, max: 4 } as const;

/** A sticker placed on the table. Layered with strokes by `z`; always below cards. */
/** Post-its and text boxes are stickers with text: kinds `note` and `text`. */
export const NOTE_KINDS = ['note', 'text'] as const;
export const noteTextSchema = z.string().max(600);

export const stickerSchema = z.object({
    id: idSchema,
    by: idSchema,
    kind: stickerKindSchema,
    text: noteTextSchema.optional(),
    color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .optional(),
    x: z.number().finite(),
    y: z.number().finite(),
    scale: z.number().min(STICKER_SCALE.min).max(STICKER_SCALE.max),
    rotation: z.number().finite(),
    z: z.number().int().nonnegative(),
});
export type Sticker = z.infer<typeof stickerSchema>;
