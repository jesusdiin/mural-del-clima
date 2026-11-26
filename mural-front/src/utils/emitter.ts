type Handler<T> = (payload: T) => void;

/** Minimal typed event emitter (no dependency). */
export class Emitter<Events extends object> {
    private handlers: { [K in keyof Events]?: Set<Handler<Events[K]>> } = {};

    on<K extends keyof Events>(event: K, handler: Handler<Events[K]>): () => void {
        (this.handlers[event] ??= new Set()).add(handler);
        return () => this.handlers[event]?.delete(handler);
    }

    emit<K extends keyof Events>(event: K, payload: Events[K]): void {
        this.handlers[event]?.forEach((h) => h(payload));
    }

    clear(): void {
        this.handlers = {};
    }
}
