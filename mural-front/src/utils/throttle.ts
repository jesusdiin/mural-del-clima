export interface Throttled<A extends unknown[]> {
    (...args: A): void;
    /** Drops a pending trailing call. */
    cancel(): void;
}

/**
 * Leading + trailing throttle: the first call runs immediately, later calls within
 * `intervalMs` collapse into one trailing call with the latest arguments.
 */
export function throttle<A extends unknown[]>(
    fn: (...args: A) => void,
    intervalMs: number,
): Throttled<A> {
    let last = -Infinity;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let pending: A | null = null;

    const run = (args: A) => {
        last = Date.now();
        fn(...args);
    };

    const throttled = (...args: A) => {
        const wait = intervalMs - (Date.now() - last);
        if (wait <= 0 && !timer) {
            run(args);
            return;
        }
        pending = args;
        if (!timer) {
            timer = setTimeout(
                () => {
                    timer = null;
                    if (pending) {
                        const next = pending;
                        pending = null;
                        run(next);
                    }
                },
                Math.max(wait, 0),
            );
        }
    };

    throttled.cancel = () => {
        if (timer) clearTimeout(timer);
        timer = null;
        pending = null;
    };

    return throttled;
}
