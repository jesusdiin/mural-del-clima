import { onScopeDispose, watch, type ShallowRef } from 'vue';
import { DEMO_TEMPLATE, type RoomCode } from '@mural/shared';
import type { MuralEngine } from '@/mural/MuralEngine';
import type { CardVisual } from '@/mural/types';
import { useRoomUiStore } from '@/stores/room-ui';
import { usePreferencesStore } from '@/stores/preferences';
import { loadFacilitatorKey } from './facilitator-keys';
import { RoomClient } from './RoomClient';

// Phase 1 has a single neutral template. Later the room state will name its template.
const CARD_VISUALS: CardVisual[] = DEMO_TEMPLATE.cards.map(({ id, title, color, batch }) => ({
    id,
    title,
    color,
    label: `Lote ${batch + 1}`,
}));

declare global {
    interface Window {
        /** Dev-only diagnostics for e2e tests. */
        __mural?: {
            selfId: () => string | null;
            inspectCard: MuralEngine['inspectCard'];
            cardCount: () => number;
        };
    }
}

/**
 * Bridges the three layers: RoomClient (network) → MuralEngine (scene) and the UI store.
 * Connects once the engine is ready; tears everything down with the component scope.
 */
export function useRoom(code: RoomCode, engine: ShallowRef<MuralEngine | null>) {
    const ui = useRoomUiStore();
    const prefs = usePreferencesStore();
    ui.reset(code);

    let client: RoomClient | null = null;
    const cleanups: Array<() => void> = [];

    function connect(scene: MuralEngine): void {
        const c = new RoomClient({
            code,
            name: prefs.name,
            color: prefs.color,
            facilitatorKey: loadFacilitatorKey(code),
        });
        client = c;
        scene.setCardVisuals(CARD_VISUALS);
        const syncParticipants = () =>
            scene.setParticipants(ui.participants.map((p) => ({ ...p })));

        c.on('status', (s) => (ui.status = s));
        c.on('state', (m) => {
            ui.applySnapshot(m);
            scene.setSelfId(m.selfId);
            syncParticipants();
            scene.setCards(m.cards);
            // After a reconnect the server may still hold locks from our previous socket,
            // while setCards() dropped any local drag: hand those cards back.
            for (const card of m.cards) {
                if (card.lockedBy === m.selfId) {
                    c.releaseCard(card.id, card.x, card.y, card.rotation);
                }
            }
        });
        c.on('presence', (m) => {
            ui.applyPresence(m);
            syncParticipants();
            if (m.event === 'left') scene.removeCursor(m.participant.id);
        });
        c.on('card', (m) => scene.applyPlacement(m.card));
        c.on('batch', (m) => {
            ui.applyBatch(m);
            scene.addCards(m.cards);
        });
        c.on('cursor', (m) => scene.setCursor(m.id, m.x, m.y));
        c.on('error', (m) => {
            if (m.code !== 'rate_limited') ui.lastError = m.code;
        });

        cleanups.push(
            scene.on('cardGrab', ({ id }) => c.grabCard(id)),
            scene.on('cardDrag', ({ id, x, y }) => c.sendCardMove(id, x, y)),
            scene.on('cardDrop', ({ id, x, y, rotation }) => c.releaseCard(id, x, y, rotation)),
            scene.on('pointerMove', ({ x, y }) => c.sendCursor(x, y)),
        );

        if (import.meta.env.DEV) {
            window.__mural = {
                selfId: () => ui.selfId,
                inspectCard: (id) => scene.inspectCard(id),
                cardCount: () => scene.cardCount(),
            };
        }
    }

    const stop = watch(
        engine,
        (scene) => {
            if (scene && !client) connect(scene);
        },
        { immediate: true },
    );

    watch(
        () => [prefs.name, prefs.color] as const,
        ([name, color]) => client?.updateIdentity(name, color),
    );

    onScopeDispose(() => {
        stop();
        cleanups.forEach((fn) => fn());
        client?.close();
        client = null;
        if (import.meta.env.DEV) delete window.__mural;
    });

    return {
        /** Asks the server to release the next batch. The server checks the role. */
        releaseNextBatch: () => client?.releaseBatch(ui.releasedBatches),
    };
}
