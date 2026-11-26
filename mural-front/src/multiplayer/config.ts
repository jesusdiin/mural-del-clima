/** Realtime host without protocol. Empty in dev → same origin through the Vite proxy. */
export function realtimeHost(): string {
    const configured = import.meta.env.VITE_REALTIME_HOST?.trim();
    return configured || window.location.host;
}

export function realtimeHttpBase(): string {
    const host = realtimeHost();
    if (host === window.location.host) return '';
    const secure = !host.startsWith('localhost') && !host.startsWith('127.0.0.1');
    return `${secure ? 'https' : 'http'}://${host}`;
}

/** Must match the Durable Object binding name, kebab-cased by PartyServer. */
export const PARTY_NAME = 'mural-room';
