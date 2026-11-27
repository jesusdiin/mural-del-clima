/**
 * Facilitator keys: a random secret handed to whoever creates the room. Only its SHA-256
 * hash is stored, so reading the DO storage does not reveal a usable key.
 */
export function generateKey(): string {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

export async function hashKey(key: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time comparison of the candidate's hash against the stored hash. */
export async function verifyKey(
    candidate: string | undefined,
    storedHash: string | null,
): Promise<boolean> {
    if (!candidate || !storedHash) return false;
    const hash = await hashKey(candidate);
    if (hash.length !== storedHash.length) return false;
    let diff = 0;
    for (let i = 0; i < hash.length; i++) diff |= hash.charCodeAt(i) ^ storedHash.charCodeAt(i);
    return diff === 0;
}
