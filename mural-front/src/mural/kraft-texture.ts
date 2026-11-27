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

function tile(size: number, paint: (ctx: CanvasRenderingContext2D) => void): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.WHITE;
    paint(ctx);
    return Texture.from(canvas);
}

function grain(ctx: CanvasRenderingContext2D, size: number, amount: number): void {
    const img = ctx.getImageData(0, 0, size, size);
    for (let i = 0; i < img.data.length; i += 4) {
        const n = (Math.random() - 0.5) * amount;
        img.data[i] = (img.data[i] ?? 0) + n;
        img.data[i + 1] = (img.data[i + 1] ?? 0) + n;
        img.data[i + 2] = (img.data[i + 2] ?? 0) + n;
    }
    ctx.putImageData(img, 0, 0);
}

const paperCache = new Map<string, Texture>();

/** Repeating tile for each paper type of the canvas. */
export function createPaperTexture(paper: string): Texture {
    const cached = paperCache.get(paper);
    if (cached) return cached;
    let texture: Texture;
    switch (paper) {
        case 'beige':
            texture = tile(256, (ctx) => {
                ctx.fillStyle = '#faf5e1';
                ctx.fillRect(0, 0, 256, 256);
                grain(ctx, 256, 8);
            });
            break;
        case 'white':
            texture = tile(256, (ctx) => {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, 256, 256);
                grain(ctx, 256, 5);
            });
            break;
        case 'grid':
            texture = tile(120, (ctx) => {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, 120, 120);
                ctx.strokeStyle = 'rgba(46,125,252,0.28)';
                ctx.lineWidth = 2;
                ctx.strokeRect(0, 0, 120, 120);
                ctx.strokeStyle = 'rgba(46,125,252,0.12)';
                ctx.lineWidth = 1;
                for (const v of [30, 60, 90]) {
                    ctx.beginPath();
                    ctx.moveTo(v, 0);
                    ctx.lineTo(v, 120);
                    ctx.moveTo(0, v);
                    ctx.lineTo(120, v);
                    ctx.stroke();
                }
            });
            break;
        case 'dots':
            texture = tile(60, (ctx) => {
                ctx.fillStyle = '#faf5e1';
                ctx.fillRect(0, 0, 60, 60);
                ctx.fillStyle = 'rgba(0,0,0,0.22)';
                ctx.beginPath();
                ctx.arc(30, 30, 2.6, 0, Math.PI * 2);
                ctx.fill();
            });
            break;
        case 'black':
            texture = tile(256, (ctx) => {
                ctx.fillStyle = '#1b1d1b';
                ctx.fillRect(0, 0, 256, 256);
                grain(ctx, 256, 12);
            });
            break;
        default:
            texture = createKraftTexture();
    }
    paperCache.set(paper, texture);
    return texture;
}

/** Table colour around the paper, per theme (flat, so it does not distract). */
export const DESK_COLORS = { light: 0xefe8cc, dark: 0x0e0e0e } as const;
