import manifest from '@/assets-manifest/stickers.json';

export interface StickerEntry {
    id: string;
    src: string;
    w: number;
    h: number;
}

export interface StickerCategory {
    id: string;
    name: string;
    stickers: StickerEntry[];
}

/** HxNF sticker sheets (Imagen Institucional → Stickers), converted to WebP. */
export const STICKER_CATEGORIES: StickerCategory[] = manifest.categories;

const byId = new Map(STICKER_CATEGORIES.flatMap((c) => c.stickers).map((s) => [s.id, s]));

export function stickerSrc(kind: string): string | null {
    return byId.get(kind)?.src ?? null;
}

/** Sizes offered in the picker, as sticker scale. */
export const STICKER_SIZES = [
    { label: 'S', scale: 0.6 },
    { label: 'M', scale: 1 },
    { label: 'L', scale: 1.6 },
    { label: 'XL', scale: 2.4 },
] as const;
