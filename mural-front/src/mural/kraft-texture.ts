import { Texture } from 'pixi.js';

/**
 * Procedural kraft paper tile: warm base, mottled tone, fine fibres. Generated at runtime,
 * so no third-party artwork is shipped. Elements wrap at the edges so the tile repeats seamlessly.
 */
export function createKraftTexture(size = 512): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.WHITE;

    ctx.fillStyle = '#c4a073';
    ctx.fillRect(0, 0, size, size);

    // Every element is drawn at the wrapped offsets too, so the tile repeats without seams.
    const wrapped = (x: number, y: number, reach: number, draw: (x: number, y: number) => void) => {
        for (const dx of [-size, 0, size]) {
            for (const dy of [-size, 0, size]) {
                const px = x + dx;
                const py = y + dy;
                if (px + reach < 0 || py + reach < 0 || px - reach > size || py - reach > size)
                    continue;
                draw(px, py);
            }
        }
    };

    // Mottling: soft light/dark blotches.
    for (let i = 0; i < 260; i++) {
        const r = 8 + Math.random() * 46;
        const light = Math.random() > 0.5;
        wrapped(Math.random() * size, Math.random() * size, r, (x, y) => {
            const g = ctx.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, light ? 'rgba(236,206,160,0.10)' : 'rgba(120,82,44,0.08)');
            g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = g;
            ctx.fillRect(x - r, y - r, r * 2, r * 2);
        });
    }

    // Fibres: short, mostly horizontal strokes.
    for (let i = 0; i < 1400; i++) {
        const len = 3 + Math.random() * 14;
        const angle = (Math.random() - 0.5) * 0.9;
        const stroke = Math.random() > 0.55 ? 'rgba(92,62,30,0.16)' : 'rgba(240,215,170,0.18)';
        const width = Math.random() * 0.9 + 0.3;
        wrapped(Math.random() * size, Math.random() * size, len, (x, y) => {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
            ctx.stroke();
        });
    }

    // Grain.
    const img = ctx.getImageData(0, 0, size, size);
    for (let i = 0; i < img.data.length; i += 4) {
        const n = (Math.random() - 0.5) * 14;
        img.data[i] = (img.data[i] ?? 0) + n;
        img.data[i + 1] = (img.data[i + 1] ?? 0) + n;
        img.data[i + 2] = (img.data[i + 2] ?? 0) + n;
    }
    ctx.putImageData(img, 0, 0);

    return Texture.from(canvas);
}
