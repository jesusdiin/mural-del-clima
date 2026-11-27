import { onBeforeUnmount, onMounted } from 'vue';
import type { EngineTool } from '@/mural/types';
import { useToolsStore } from '@/stores/tools';

const KEYS: Record<string, EngineTool> = {
    v: 'hand',
    h: 'hand',
    c: 'crayon',
    m: 'marker',
    e: 'eraser',
};

function typingInField(target: EventTarget | null): boolean {
    return (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
    );
}

/** V/H hand · C crayon · M marker · E eraser · hold Space to pan. */
export function useToolShortcuts(): void {
    const tools = useToolsStore();

    function onKeyDown(e: KeyboardEvent): void {
        if (typingInField(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.code === 'Space') {
            tools.spaceHeld = true;
            e.preventDefault();
            return;
        }
        const tool = KEYS[e.key.toLowerCase()];
        if (tool) tools.tool = tool;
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
