/** Random id that satisfies `idSchema` (alphanumeric, dash, underscore). */
export function randomId(prefix = ''): string {
    const bytes = new Uint8Array(9);
    crypto.getRandomValues(bytes);
    const body = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('');
    return `${prefix}${body}`;
}
