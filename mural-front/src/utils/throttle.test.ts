import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { throttle } from './throttle';

describe('throttle', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('runs the first call, then one trailing call with the latest args', () => {
        const fn = vi.fn();
        const t = throttle(fn, 50);
        t(1);
        t(2);
        t(3);
        expect(fn).toHaveBeenCalledTimes(1);
        expect(fn).toHaveBeenLastCalledWith(1);
        vi.advanceTimersByTime(50);
        expect(fn).toHaveBeenCalledTimes(2);
        expect(fn).toHaveBeenLastCalledWith(3);
    });

    it('cancel drops the trailing call', () => {
        const fn = vi.fn();
        const t = throttle(fn, 50);
        t(1);
        t(2);
        t.cancel();
        vi.advanceTimersByTime(100);
        expect(fn).toHaveBeenCalledTimes(1);
    });
});
