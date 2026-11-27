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

export interface MuralEngineEvents {
    cardGrab: { id: string };
    cardDrag: { id: string; x: number; y: number };
    cardDrop: { id: string; x: number; y: number; rotation: number };
    pointerMove: { x: number; y: number };
}
