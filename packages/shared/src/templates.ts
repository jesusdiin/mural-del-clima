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

/** One colour per batch, so each batch reads as a set on the mural. */
const BATCH_COLORS = ['#f6e7b0', '#cfe8d5', '#f4c9c0', '#c9dcf2', '#e6d4f0'];
const BATCHES = 5;
const CARDS_PER_BATCH = 5;

export const DEMO_TEMPLATE: MuralTemplate = {
    id: 'demo',
    name: 'Prototype demo',
    cards: Array.from({ length: BATCHES * CARDS_PER_BATCH }, (_, i) => {
        const batch = Math.floor(i / CARDS_PER_BATCH);
        return {
            id: `card-${i + 1}`,
            title: `Card ${i + 1}`,
            color: BATCH_COLORS[batch] ?? '#f6e7b0',
            batch,
        };
    }),
};

/** Number of batches in a template (batches are numbered 0..n-1 without gaps). */
export function batchCount(template: MuralTemplate): number {
    return template.cards.reduce((max, card) => Math.max(max, card.batch + 1), 0);
}

export function cardsOfBatch(template: MuralTemplate, batch: number): TemplateCard[] {
    return template.cards.filter((card) => card.batch === batch);
}
