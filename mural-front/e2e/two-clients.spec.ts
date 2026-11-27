import { expect, test, type Page } from '@playwright/test';

async function cardPosition(page: Page, id: string) {
    return page.evaluate((cardId) => window.__mural?.inspectCard(cardId) ?? null, id);
}

async function cardCount(page: Page) {
    return page.evaluate(() => window.__mural?.cardCount() ?? -1);
}

async function waitForRoom(page: Page) {
    await expect(page.getByTestId('connection-status')).toHaveAttribute('data-status', 'open', {
        timeout: 15_000,
    });
    await expect.poll(() => cardCount(page)).toBeGreaterThanOrEqual(0);
}

test('facilitator releases batches and participants arrange them', async ({ browser }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const a = await ctxA.newPage();
    const b = await ctxB.newPage();

    // A creates the room as facilitator.
    await a.goto('/');
    await a.getByTestId('name-input').fill('Alice');
    await a.getByTestId('role-facilitator').click();
    await a.getByTestId('create-room').click();
    await a.waitForURL(/\/room\/[A-Z0-9]{6}$/);
    const code = (await a.getByTestId('room-code').textContent())?.trim() ?? '';
    expect(code).toMatch(/^[A-Z0-9]{6}$/);

    // B joins as participant.
    await b.goto('/');
    await b.getByTestId('name-input').fill('Bob');
    await b.getByTestId('join-code').fill(code);
    await b.getByTestId('join-room').click();
    await b.waitForURL(`**/room/${code}`);

    await waitForRoom(a);
    await waitForRoom(b);

    // Presence and roles.
    await expect(a.getByTestId('participant-count')).toHaveText('2');
    await expect(b.getByTestId('participant-count')).toHaveText('2');
    await expect(b.locator('[data-role="facilitator"]')).toHaveAttribute('title', /Alice/);

    // Empty mural; only the facilitator can release.
    expect(await cardCount(a)).toBe(0);
    expect(await cardCount(b)).toBe(0);
    await expect(a.getByTestId('release-batch')).toBeVisible();
    await expect(b.getByTestId('release-batch')).toHaveCount(0);
    await expect(b.getByTestId('batch-caption')).toContainText('Esperando');

    // Batch 1.
    await a.getByTestId('release-batch').click();
    await expect.poll(() => cardCount(a)).toBe(5);
    await expect.poll(() => cardCount(b)).toBe(5);
    await expect(b.getByTestId('batch-caption')).toHaveText('Lote 1 de 5');

    // B arranges the top card of the stack (card-5) once the dealing animation settles.
    await expect
        .poll(async () => {
            const p1 = await cardPosition(b, 'card-5');
            await b.waitForTimeout(100);
            const p2 = await cardPosition(b, 'card-5');
            return p1 && p2 ? Math.hypot(p2.world.x - p1.world.x, p2.world.y - p1.world.y) : 99;
        })
        .toBeLessThan(0.5);
    const before = await cardPosition(b, 'card-5');
    if (!before) throw new Error('card-5 not rendered');
    const { x, y } = before.screen;
    await b.mouse.move(x, y);
    await b.mouse.down();
    for (let i = 1; i <= 10; i++) {
        await b.mouse.move(x + i * 25, y + i * 5);
    }
    await b.mouse.up();

    const afterB = await cardPosition(b, 'card-5');
    if (!afterB) throw new Error('card-5 vanished');
    expect(afterB.world.x).toBeGreaterThan(before.world.x + 20);
    await expect
        .poll(async () => {
            const p = await cardPosition(a, 'card-5');
            return p
                ? Math.hypot(p.world.x - afterB.world.x, p.world.y - afterB.world.y)
                : Infinity;
        })
        .toBeLessThan(1);

    // Batch 2.
    await a.getByTestId('release-batch').click();
    await expect.poll(() => cardCount(b)).toBe(10);
    await expect(a.getByTestId('release-batch')).toContainText('Soltar lote 3');

    // Reload: B recovers cards and progress; A keeps the facilitator role.
    await b.reload();
    await waitForRoom(b);
    await expect.poll(() => cardCount(b)).toBe(10);
    await expect(b.getByTestId('batch-panel')).toHaveAttribute('data-released', '2');
    await a.reload();
    await waitForRoom(a);
    await expect(a.getByTestId('release-batch')).toBeVisible();

    await ctxB.close();
    await expect(a.getByTestId('participant-count')).toHaveText('1');
    await ctxA.close();
});

test('unknown room shows a not-found state', async ({ page }) => {
    await page.goto('/room/ZZZZZZ');
    await expect(page.getByRole('alert')).toContainText('Sala no encontrada');
});
