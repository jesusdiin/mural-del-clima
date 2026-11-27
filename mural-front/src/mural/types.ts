import type { Tool } from '@mural/shared';
import type { ShapeTool } from './ink/shapes';

/** What the renderer needs to draw a card. Mapped from template content by the caller. */
export interface CardVisual {
    id: string;
    title: string;
    number?: number;
    /** Small images used on the mural (picture side / text side). */
    front: string;
    back: string;
}

export interface CardPlacement {
    id: string;
    x: number;
    y: number;
    rotation: number;
    z: number;
    lockedBy: string | null;
    flipped: boolean;
    scale: number;
}

export interface ParticipantVisual {
    id: string;
    name: string;
    color: string;
}

/** What the pointer does on the mural. `hand` moves cards/stickers and pans. */
export type EngineTool = 'hand' | Tool | ShapeTool | 'eraser' | 'sticker' | 'note' | 'text';

export type SelectionKind = 'card' | 'sticker';

export interface Selection {
    kind: SelectionKind;
    id: string;
}

export interface MuralEngineEvents {
    strokeStart: { id: string; tool: Tool; color: string; size: number; x: number; y: number };
    strokePoints: { id: string; points: number[] };
    strokeEnd: { id: string };
    erase: { strokes: string[]; connections: string[]; stickers: string[] };
    cardGrab: { id: string };
    cardDrag: { id: string; x: number; y: number };
    cardDrop: { id: string; x: number; y: number; rotation: number };
    /** A card or sticker was clicked (not dragged), or the empty table was clicked (null). */
    select: { selection: Selection | null };
    stickerPlace: {
        id: string;
        kind: string;
        x: number;
        y: number;
        scale: number;
        rotation: number;
        note?: { text: string; color: string };
    };
    /** Open the text editor for a post-it / text box (screen coordinates, CSS px). */
    noteEdit: {
        id: string;
        kind: 'note' | 'text';
        text: string;
        color: string;
        x: number;
        y: number;
        width: number;
        zoom: number;
    };
    stickerMove: { id: string; x: number; y: number; final: boolean };
    pointerMove: { x: number; y: number };
}
