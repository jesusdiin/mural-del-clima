import type { Tool } from '@mural/shared';

/** What the renderer needs to draw a card. Mapped from template content by the caller. */
export interface CardVisual {
    id: string;
    title: string;
    color: string;
    /** Small caption at the bottom of the card, e.g. its batch. */
    label?: string;
}

export interface CardPlacement {
    id: string;
    x: number;
    y: number;
    rotation: number;
    z: number;
    lockedBy: string | null;
}

export interface ParticipantVisual {
    id: string;
    name: string;
    color: string;
}

/** What the pointer does on the mural. `hand` moves cards and pans. */
export type EngineTool = 'hand' | Tool | 'eraser';

export interface MuralEngineEvents {
    strokeStart: { id: string; tool: Tool; color: string; x: number; y: number };
    strokePoints: { id: string; points: number[] };
    strokeEnd: { id: string };
    erase: { strokes: string[]; connections: string[] };
    cardGrab: { id: string };
    cardDrag: { id: string; x: number; y: number };
    cardDrop: { id: string; x: number; y: number; rotation: number };
    pointerMove: { x: number; y: number };
}
