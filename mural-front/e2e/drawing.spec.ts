import { expect, test, type Page } from '@playwright/test';

type XY = { x: number; y: number };

async function screenOf(page: Page, id: string): Promise<XY> {
    const p = await page.evaluate((cardId) => window.__mural?.inspectCard(cardId) ?? null, id);
    if (!p) throw new Error(`${id} not rendered`);
    return p.screen;
}

async function ink(page: Page) {
    return page.evaluate(() => window.__mural?.inkStats() ?? null);
}

/** Headless Chromium renders WebGL in software (~130 ms per pointer move), so strokes stay short. */
async function stroke(page: Page, from: XY, to: XY, steps = 10, wave = 0): Promise<void> {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        await page.mouse.move(
            from.x + (to.x - from.x) * t,
            from.y + (to.y - from.y) * t + Math.sin(t * Math.PI * 4) * wave,
        );
    }
    await page.mouse.up();
}

async function waitSettled(page: Page, id: string): Promise<void> {
    await expect
        .poll(async () => {
            const a = await screenOf(page, id);
            await page.waitForTimeout(100);
            const b = await screenOf(page, id);
            return Math.hypot(b.x - a.x, b.y - a.y);
        })
        .toBeLessThan(0.5);
}

test('participants draw, link cards with arrows and erase', async ({ browser }) => {
    test.setTimeout(120_000);
    const a = await (await browser.newContext()).newPage();
    const bCtx = await browser.newContext();
    let b = await bCtx.newPage();

    await a.goto('/');
    await a.getByTestId('role-facilitator').click();
    await a.getByTestId('create-room').click();
    await a.waitForURL(/\/room\/[A-Z0-9]{6}$/);
    const code = (await a.getByTestId('room-code').textContent())?.trim() ?? '';

    await b.goto(`/room/${code}`);
    for (const page of [a, b]) {
        await expect(page.getByTestId('connection-status')).toHaveAttribute('data-status', 'open', {
            timeout: 15_000,
        });
    }

    await a.getByTestId('release-batch').click();
    await expect(a.getByTestId('release-batch')).toContainText('Soltar lote 2');
    await a.getByTestId('release-batch').click();
    await expect.poll(() => b.evaluate(() => window.__mural?.cardCount())).toBe(10);
    await waitSettled(b, 'card-10');

    // B pulls card-10 out of its stack with the hand, so the arrow has room.
    const start10 = await screenOf(b, 'card-10');
    await stroke(b, start10, { x: start10.x + 400, y: start10.y - 80 });
    await waitSettled(b, 'card-10');

    // B links card-5 → card-10 with the marker.
    await b.getByTestId('tool-marker').click();
    await stroke(b, await screenOf(b, 'card-5'), await screenOf(b, 'card-10'));

    await expect.poll(async () => (await ink(a))?.connections.length).toBe(1);
    const linked = (await ink(a))?.connections[0];
    expect(linked).toMatchObject({ from: 'card-5', to: 'card-10' });
    await expect.poll(async () => (await ink(b))?.strokes).toBe(0); // the stroke became the arrow

    // B moves card-10 with the hand; the arrow end follows it on A.
    const endBefore = linked?.end;
    if (!endBefore) throw new Error('arrow has no geometry');
    await b.keyboard.press('v');
    const p10 = await screenOf(b, 'card-10');
    await stroke(b, p10, { x: p10.x + 20, y: p10.y + 220 });
    await expect
        .poll(async () => {
            const end = (await ink(a))?.connections[0]?.end;
            return end ? end.y - endBefore.y : 0;
        })
        .toBeGreaterThan(200);

    // B scribbles on the paper with the crayon; A sees it.
    await b.keyboard.press('c');
    const vp = b.viewportSize() ?? { width: 1280, height: 720 };
    const from = { x: vp.width * 0.6, y: vp.height * 0.7 };
    const to = { x: vp.width * 0.85, y: vp.height * 0.7 };
    await stroke(b, from, to, 16, 25);
    await expect.poll(async () => (await ink(a))?.strokes).toBe(1);

    // A erases it.
    await a.getByTestId('tool-eraser').click();
    await stroke(a, { x: from.x + 100, y: from.y - 60 }, { x: from.x + 100, y: from.y + 60 });
    await expect.poll(async () => (await ink(a))?.strokes).toBe(0);
    await expect.poll(async () => (await ink(b))?.strokes).toBe(0);

    // B reloads: the arrow is still there.
    await b.close();
    b = await bCtx.newPage();
    await b.goto(`/room/${code}`);
    await expect(b.getByTestId('connection-status')).toHaveAttribute('data-status', 'open', {
        timeout: 15_000,
    });
    await expect.poll(async () => (await ink(b))?.connections.length).toBe(1);
});
