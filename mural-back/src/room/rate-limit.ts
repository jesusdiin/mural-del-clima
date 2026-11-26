/** Simple token bucket. `now` is injectable for tests. */
export class TokenBucket {
    private tokens: number;
    private last: number;

    constructor(
        private readonly capacity: number,
        private readonly refillPerSecond: number,
        now: number = Date.now(),
    ) {
        this.tokens = capacity;
        this.last = now;
    }

    take(now: number = Date.now()): boolean {
        const elapsed = Math.max(0, now - this.last) / 1000;
        this.last = now;
        this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerSecond);
        if (this.tokens < 1) return false;
        this.tokens -= 1;
        return true;
    }
}
