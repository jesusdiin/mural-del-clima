import { Texture } from 'pixi.js';

let cached: Texture | null = null;

/**
 * Waxy grain for crayon strokes: white with uneven alpha and small gaps, so the stroke
 * colour (applied as a tint) shows paper through it like a real crayon. Procedural.
 */
export function crayonTexture(): Texture {
    if (cached) return cached;
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.WHITE;

    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const i = (y * size + x) * 4;
            // Horizontal streaks plus speckle: wax catching on paper fibres.
            const streak = Math.sin((y + Math.random() * 2) * 1.7) * 0.15;
            const alpha = Math.random() < 0.12 ? 0.15 : 0.6 + Math.random() * 0.4 + streak;
            img.data[i] = 255;
            img.data[i + 1] = 255;
            img.data[i + 2] = 255;
            img.data[i + 3] = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
        }
    }
    ctx.putImageData(img, 0, 0);

    cached = Texture.from(canvas);
    cached.source.style.addressMode = 'repeat';
    return cached;
}
