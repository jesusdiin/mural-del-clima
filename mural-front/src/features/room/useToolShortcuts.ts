import { onBeforeUnmount, onMounted } from 'vue';
import type { Tool } from '@mural/shared';
import type { EngineTool } from '@/mural/types';
import { useToolsStore } from '@/stores/tools';

const KEYS: Record<string, EngineTool> = {
    v: 'hand',
    h: 'hand',
    p: 'pen',
    m: 'marker',
    c: 'crayon',
    b: 'brush',
    u: 'highlighter',
    l: 'line',
    a: 'arrow',
    r: 'rect',
    o: 'ellipse',
    e: 'eraser',
    s: 'sticker',
    n: 'note',
    t: 'text',
};
const FREEHAND = new Set<EngineTool>(['pen', 'marker', 'crayon', 'brush', 'highlighter']);

export interface ShortcutActions {
    undo: () => void;
    /** Turns the current selection (card or sticker) by `delta` radians. */
    rotateSelection: (delta: number) => void;
    /** Turns the whole table for this viewer. */
    rotateView: (delta: number) => void;
    flipSelection: () => void;
    deleteSelection: () => void;
    zoom: (factor: number) => void;
    fit: () => void;
    deselect: () => void;
}

function typingInField(target: EventTarget | null): boolean {
    return (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
    );
}

/**
 * Tools: V/H hand · P pen · M marker · C crayon · B brush · U highlighter · L line · A arrow ·
 * R rectangle · O ellipse · E eraser · S sticker · hold Space to pan.
 * Editing: Ctrl+Z undo · Q/W turn the selection · Shift+Q/W turn the table · F flip ·
 * Supr delete sticker · +/- zoom · 0 fit · Esc deselect.
 */
export function useToolShortcuts(actions: ShortcutActions): void {
    const tools = useToolsStore();

    function onKeyDown(e: KeyboardEvent): void {
        if (typingInField(e.target)) return;
        const key = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && key === 'z' && !e.shiftKey) {
            e.preventDefault();
            actions.undo();
            return;
        }
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.code === 'Space') {
            tools.spaceHeld = true;
            e.preventDefault();
            return;
        }
        const turn = Math.PI / 12;
        if (key === 'q' || key === 'w') {
            const sign = key === 'q' ? -1 : 1;
            if (e.shiftKey) actions.rotateView((sign * Math.PI) / 2);
            else actions.rotateSelection(sign * turn);
            return;
        }
        if (key === 'f') return actions.flipSelection();
        if (key === 'delete' || key === 'backspace') return actions.deleteSelection();
        if (key === '+' || key === '=') return actions.zoom(1.25);
        if (key === '-') return actions.zoom(1 / 1.25);
        if (key === '0') return actions.fit();
        if (key === 'escape') return actions.deselect();
        const tool = KEYS[key];
        if (!tool) return;
        tools.tool = tool;
        if (FREEHAND.has(tool)) tools.shapeStyle = tool as Tool;
    }

    function onKeyUp(e: KeyboardEvent): void {
        if (e.code === 'Space') tools.spaceHeld = false;
    }

    function onBlur(): void {
        tools.spaceHeld = false;
    }

    onMounted(() => {
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('blur', onBlur);
    });
    onBeforeUnmount(() => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
    });
}
