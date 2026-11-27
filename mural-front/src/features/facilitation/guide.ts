import slides from './slides.json';

/**
 * Facilitator script, built from "Material de facilitación — Público general (cartas originales),
 * Mural del Clima 2ª generación". Slides are rendered from the PDF to /facilitation/slide-NN.webp.
 * Only the facilitator's UI shows this.
 */
export interface GuideSlide {
    n: number;
    title: string;
    text: string;
}

export const GUIDE_SLIDES: GuideSlide[] = slides;

export function slideSrc(n: number, small = false): string {
    return `/facilitation/slide-${String(n).padStart(2, '0')}${small ? '-sm' : ''}.webp`;
}

export interface GuidePhase {
    id: string;
    label: string;
    /** Clock time in the 3 h workshop script. */
    time: string;
    minutes: number;
    from: number;
    to: number;
    /** Dealing step (0-based) the facilitator releases in this phase. */
    batch?: number;
    tip: string;
}

/** Phases of the workshop with their slide ranges, timings and dealing steps. */
export const GUIDE_PHASES: GuidePhase[] = [
    {
        id: 'prep',
        label: 'Preparación',
        time: '−0:30',
        minutes: 30,
        from: 1,
        to: 8,
        tip: 'Llega 30 min antes, prepara la mesa y revisa cómo leer el guion.',
    },
    {
        id: 'intro',
        label: 'Introducción',
        time: '0:00',
        minutes: 15,
        from: 9,
        to: 11,
        tip: 'Presenta las dos partes del taller y lanza las preguntas de apertura.',
    },
    {
        id: 'lote1',
        label: 'Lote 1',
        time: '0:15',
        minutes: 12,
        from: 12,
        to: 16,
        batch: 0,
        tip: '2 min para ordenar causa → efecto SIN darles la vuelta. Después, 5 preguntas.',
    },
    {
        id: 'lote2',
        label: 'Lote 2',
        time: '0:27',
        minutes: 10,
        from: 17,
        to: 17,
        batch: 1,
        tip: 'Lectura individual y luego en grupo; incorporar al mural. 10 min.',
    },
    {
        id: 'lote3',
        label: 'Lote 3',
        time: '0:37',
        minutes: 12,
        from: 18,
        to: 18,
        batch: 2,
        tip: 'Alinear las cartas nuevas en el centro y trazar las flechas con plumón.',
    },
    {
        id: 'lote4',
        label: 'Lote 4',
        time: '0:49',
        minutes: 12,
        from: 19,
        to: 21,
        batch: 3,
        tip: 'Leer en voz alta e incorporar, trazando flechas. Imagen 3 opcional.',
    },
    {
        id: 'lote5',
        label: 'Lote 5',
        time: '1:01',
        minutes: 7,
        from: 22,
        to: 22,
        batch: 4,
        tip: 'Reparte el lote 5 EXCEPTO las cartas 37, 38, 39, 40 y 42. 7 min.',
    },
    {
        id: 'lote5b',
        label: 'Consecuencias humanas',
        time: '1:08',
        minutes: 4,
        from: 23,
        to: 23,
        batch: 5,
        tip: 'Que el grupo adivine las 5 cartas restantes; luego suéltalas en el mural.',
    },
    {
        id: 'creatividad',
        label: 'Creatividad y síntesis',
        time: '1:12',
        minutes: 18,
        from: 24,
        to: 26,
        tip: 'Terminar flechas, decorar (stickers, crayolas) y escribir un título grande.',
    },
    {
        id: 'reflexion',
        label: 'Reflexión y emociones',
        time: '1:30',
        minutes: 10,
        from: 27,
        to: 28,
        tip: 'Ronda de emociones en UNA palabra. Muestra la Imagen 4.',
    },
    {
        id: 'debate',
        label: 'Debate y acciones',
        time: '1:40',
        minutes: 77,
        from: 29,
        to: 57,
        tip: 'Huella de carbono, triángulo de la acción y los Pasos del Poder.',
    },
    {
        id: 'cierre',
        label: 'Conclusión',
        time: '2:57',
        minutes: 3,
        from: 58,
        to: 59,
        tip: 'Una palabra final por persona.',
    },
];

/** Facilitator-only references printed with the cards. */
export const GUIDE_EXTRAS = [
    {
        id: 'como-se-juega',
        label: '¿Cómo se juega?',
        src: '/cards/adults-es/portada-back.webp',
    },
    {
        id: 'correccion',
        label: 'Corrección (solución)',
        src: '/cards/adults-es/correccion-front.webp',
    },
    {
        id: 'correccion-2',
        label: 'Corrección (reverso)',
        src: '/cards/adults-es/correccion-back.webp',
    },
] as const;
