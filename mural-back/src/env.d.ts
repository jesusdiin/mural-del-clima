import type { MuralRoom } from './room/MuralRoom';

declare global {
    namespace Cloudflare {
        interface Env {
            MuralRoom: DurableObjectNamespace<MuralRoom>;
            /** Comma-separated list of allowed browser origins. Empty = allow all (dev only). */
            ALLOWED_ORIGINS?: string;
        }
    }
}

export {};
