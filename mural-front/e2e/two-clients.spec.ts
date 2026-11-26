import { expect, test, type Page } from '@playwright/test';

async function cardPosition(page: Page, id: string) {
    return page.evaluate((cardId) => window.__mural?.inspectCard(cardId) ?? null, id);
}

async function waitForMural(page: Page) {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-status', 'open');
    await expect.poll(() => cardPosition(page, 'card-1')).not.toBeNull();
}

test('two clients see each other and share card positions', async ({ browser }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const a = await ctxA.newPage();
    const b = await ctxB.newPage();

    // A creates the room.
    await a.goto('/');
    await a.getByTestId('name-input').fill('Alice');
    await a.getByTestId('create-room').click();
    await a.waitForURL(/\/room\/[A-Z0-9]{6}$/);
    const code = (await a.getByTestId('room-code').textContent())?.trim() ?? '';
    expect(code).toMatch(/^[A-Z0-9]{6}$/);

    // B joins with the code.
    await b.goto('/');
    await b.getByTestId('name-input').fill('Bob');
    await b.getByTestId('join-code').fill(code);
    await b.getByRole('button', { name: /Unirse/ }).click();
    await b.waitForURL(`**/room/${code}`);

    await waitForMural(a);
    await waitForMural(b);

    // Presence.
    await expect(a.getByTestId('participant-count')).toHaveText('2');
    await expect(b.getByTestId('participant-count')).toHaveText('2');

    // A drags card-1 by a known screen offset.
    const before = await cardPosition(a, 'card-1');
    if (!before) throw new Error('card-1 not rendered');
    const { x, y } = before.screen;
    await a.mouse.move(x, y);
    await a.mouse.down();
    for (let i = 1; i <= 10; i++) {
        await a.mouse.move(x + i * 15, y + i * 8);
    }
    await a.mouse.up();

    const afterA = await cardPosition(a, 'card-1');
    if (!afterA) throw new Error('card-1 vanished');
    expect(afterA.world.x).toBeGreaterThan(before.world.x + 20);

    // B converges to A's authoritative position.
    await expect
        .poll(async () => {
            const p = await cardPosition(b, 'card-1');
            return p
                ? Math.hypot(p.world.x - afterA.world.x, p.world.y - afterA.world.y)
                : Infinity;
        })
        .toBeLessThan(1);

    // A late joiner (after reload) recovers the same position from the server.
    await b.reload();
    await waitForMural(b);
    const reloaded = await cardPosition(b, 'card-1');
    expect(reloaded?.world.x).toBeCloseTo(afterA.world.x, 0);

    // Presence: B leaves → A sees one participant.
    await ctxB.close();
    await expect(a.getByTestId('participant-count')).toHaveText('1');
    await ctxA.close();
});

test('unknown room shows a not-found state', async ({ page }) => {
    await page.goto('/room/ZZZZZZ');
    await expect(page.getByRole('alert')).toContainText('Sala no encontrada');
});
