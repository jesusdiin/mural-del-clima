import { z } from 'zod';
import { idSchema } from './domain';

/**
 * Card *content* belongs to a mural template, decoupled from placement state and from the renderer.
 * The prototype ships a neutral demo template; real workshop content is out of scope.
 */
export const templateCardSchema = z.object({
    id: idSchema,
    title: z.string().max(80),
    color: z.string(),
    batch: z.number().int().nonnegative(),
});
export type TemplateCard = z.infer<typeof templateCardSchema>;

export const muralTemplateSchema = z.object({
    id: idSchema,
    name: z.string(),
    cards: z.array(templateCardSchema),
});
export type MuralTemplate = z.infer<typeof muralTemplateSchema>;

const palette = ['#f6e7b0', '#cfe8d5', '#f4c9c0', '#c9dcf2', '#e6d4f0', '#f2d7a6'];

export const DEMO_TEMPLATE: MuralTemplate = {
    id: 'demo',
    name: 'Prototype demo',
    cards: Array.from({ length: 8 }, (_, i) => ({
        id: `card-${i + 1}`,
        title: `Card ${i + 1}`,
        color: palette[i % palette.length] ?? '#f6e7b0',
        batch: 0,
    })),
};
