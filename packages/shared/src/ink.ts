import { z } from 'zod';
import { colorSchema, idSchema, LIMITS } from './domain';

export const toolSchema = z.enum(['crayon', 'marker']);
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
