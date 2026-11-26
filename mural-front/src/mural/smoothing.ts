/** Frame-rate independent exponential smoothing factor. Higher `rate` = snappier. */
export function smoothingFactor(dtSeconds: number, rate = 18): number {
    return 1 - Math.exp(-rate * dtSeconds);
}

export function shortestAngleDelta(from: number, to: number): number {
    const full = Math.PI * 2;
    return ((((to - from) % full) + full * 1.5) % full) - Math.PI;
}
