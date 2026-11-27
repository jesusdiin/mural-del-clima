import { z } from 'zod';
import { idSchema } from './domain';
import { CLIMATE_FRESK_CARDS } from './climate-fresk-cards';

/**
 * Card *content* belongs to a mural template, decoupled from placement state and from the renderer.
 * The prototype ships a neutral demo template; real workshop content is out of scope.
 */
export const templateCardSchema = z.object({
    id: idSchema,
    title: z.string().max(80),
    color: z.string(),
    batch: z.number().int().nonnegative(),
    /** Printed card number (Climate Fresk numbering). */
    number: z.number().int().positive().optional(),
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

/**
 * Climate Fresk (Mural del Clima), adults, ES, v9.0: 42 cards.
 * Batches follow the facilitation guide: lotes 1–4 as printed; lote 5 is dealt in two steps,
 * because cards 37, 38, 39, 40 and 42 (consequences for humanity) are guessed by the group
 * before being placed.
 */
export const CLIMATE_FRESK_TEMPLATE: MuralTemplate = {
    id: 'climate-fresk-adults-es-v9',
    name: 'Mural del Clima · Adultos',
    cards: CLIMATE_FRESK_CARDS.map((c) => ({
        id: c.id,
        title: c.title,
        color: BATCH_COLORS[Math.min(c.batch, 4)] ?? '#f6e7b0',
        batch: c.batch,
        number: c.number,
    })),
};

/** Human label for each dealing step of CLIMATE_FRESK_TEMPLATE. */
export const CLIMATE_FRESK_BATCH_LABELS = [
    'Lote 1',
    'Lote 2',
    'Lote 3',
    'Lote 4',
    'Lote 5',
    'Lote 5 · consecuencias humanas',
] as const;

/** The template every room uses in this phase. */
export const ACTIVE_TEMPLATE = CLIMATE_FRESK_TEMPLATE;

/** Number of batches in a template (batches are numbered 0..n-1 without gaps). */
export function batchCount(template: MuralTemplate): number {
    return template.cards.reduce((max, card) => Math.max(max, card.batch + 1), 0);
}

export function cardsOfBatch(template: MuralTemplate, batch: number): TemplateCard[] {
    return template.cards.filter((card) => card.batch === batch);
}
