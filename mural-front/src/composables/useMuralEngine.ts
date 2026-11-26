import { onBeforeUnmount, onMounted, shallowRef, type Ref } from 'vue';
import { MuralEngine } from '@/mural/MuralEngine';

/**
 * Mounts a MuralEngine into `host` and destroys it on unmount. The engine is kept in a
 * shallowRef so Vue never makes Pixi objects reactive.
 */
export function useMuralEngine(host: Ref<HTMLElement | null>) {
    const engine = shallowRef<MuralEngine | null>(null);
    const error = shallowRef<Error | null>(null);
    let disposed = false;

    onMounted(async () => {
        if (!host.value) return;
        try {
            const created = await MuralEngine.create(host.value);
            // Unmounted while Pixi was initialising.
            if (disposed) created.destroy();
            else engine.value = created;
        } catch (e) {
            error.value = e instanceof Error ? e : new Error(String(e));
        }
    });

    onBeforeUnmount(() => {
        disposed = true;
        engine.value?.destroy();
        engine.value = null;
    });

    return { engine, error };
}
