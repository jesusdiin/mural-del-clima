import { getServerByName, routePartykitRequest } from 'partyserver';
import { generateRoomCode, idSchema, parseRoomCode } from '@mural/shared';

export { MuralRoom } from './room/MuralRoom';

const JSON_HEADERS = { 'content-type': 'application/json' };

function allowedOrigins(env: Cloudflare.Env): string[] {
    return (
        env.ALLOWED_ORIGINS?.split(',')
            .map((o) => o.trim())
            .filter(Boolean) ?? []
    );
}

function originAllowed(request: Request, env: Cloudflare.Env): boolean {
    const allowed = allowedOrigins(env);
    if (allowed.length === 0) return true;
    const origin = request.headers.get('origin');
    return origin !== null && allowed.includes(origin);
}

/**
 * CORS for the HTTP API: the frontend is served from another origin (Vercel), so the
 * browser needs these headers to read /api responses. Only allowed origins are echoed.
 */
function withCors(request: Request, env: Cloudflare.Env, response: Response): Response {
    const origin = request.headers.get('origin');
    if (!origin) return response;
    const headers = new Headers(response.headers);
    headers.set('access-control-allow-origin', allowedOrigins(env).length === 0 ? '*' : origin);
    headers.append('vary', 'Origin');
    return new Response(response.body, { status: response.status, headers });
}

function preflight(): Response {
    return new Response(null, {
        status: 204,
        headers: {
            'access-control-allow-methods': 'GET, POST, OPTIONS',
            'access-control-allow-headers': 'content-type',
            'access-control-max-age': '86400',
        },
    });
}

async function handleApi(request: Request, env: Cloudflare.Env, url: URL): Promise<Response> {
    if (request.method === 'OPTIONS') return preflight();

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
        return createRoom(env);
    }

    const roomMatch = /^\/api\/rooms\/([^/]+)$/.exec(url.pathname);
    if (roomMatch && request.method === 'GET') {
        const code = parseRoomCode(roomMatch[1]);
        return code ? roomExists(env, code) : new Response(null, { status: 404 });
    }

    return new Response('not found', { status: 404 });
}

async function createRoom(env: Cloudflare.Env): Promise<Response> {
    // Retry on the (unlikely) event of a code collision.
    for (let attempt = 0; attempt < 5; attempt++) {
        const code = generateRoomCode();
        const stub = await getServerByName(env.MuralRoom, code);
        const res = await stub.fetch(new Request('https://room/init', { method: 'POST' }));
        if (res.status === 201) {
            const { facilitatorKey } = await res.json<{ facilitatorKey: string }>();
            return new Response(JSON.stringify({ code, facilitatorKey }), {
                status: 201,
                headers: JSON_HEADERS,
            });
        }
    }
    return new Response(JSON.stringify({ error: 'could_not_allocate' }), {
        status: 503,
        headers: JSON_HEADERS,
    });
}

async function roomExists(env: Cloudflare.Env, code: string): Promise<Response> {
    const stub = await getServerByName(env.MuralRoom, code);
    const res = await stub.fetch(new Request('https://room/init', { method: 'GET' }));
    return new Response(null, { status: res.status === 204 ? 204 : 404 });
}

export default {
    async fetch(request, env): Promise<Response> {
        const url = new URL(request.url);

        // Health is public and carries no data: reachable by monitors without an Origin.
        if (url.pathname === '/api/health') {
            return new Response(JSON.stringify({ ok: true }), { headers: JSON_HEADERS });
        }

        if (!originAllowed(request, env)) {
            return new Response('forbidden origin', { status: 403 });
        }

        if (url.pathname.startsWith('/api/')) {
            return withCors(request, env, await handleApi(request, env, url));
        }

        const routed = await routePartykitRequest(request, env, {
            // Only WebSocket upgrades reach the room; its HTTP API is internal.
            onBeforeRequest: () => new Response('not found', { status: 404 }),
            onBeforeConnect: (req, lobby) => {
                if (lobby.className !== 'MuralRoom' || parseRoomCode(lobby.name) !== lobby.name) {
                    return new Response('invalid room', { status: 400 });
                }
                const id = new URL(req.url).searchParams.get('_pk');
                if (!idSchema.safeParse(id).success) {
                    return new Response('invalid connection id', { status: 400 });
                }
                // Phase 2: verify the Supabase JWT here (JWKS) and attach the user id.
            },
        });
        return routed ?? new Response('not found', { status: 404 });
    },
} satisfies ExportedHandler<Cloudflare.Env>;
