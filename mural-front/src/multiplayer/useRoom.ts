import { onScopeDispose, watch, type ShallowRef } from 'vue';
import { ACTIVE_TEMPLATE, type Canvas, type RoomCode } from '@mural/shared';
import type { MuralEngine } from '@/mural/MuralEngine';
import type { CardVisual } from '@/mural/types';
import { useRoomUiStore } from '@/stores/room-ui';
import { usePreferencesStore } from '@/stores/preferences';
import { useToolsStore } from '@/stores/tools';
import { useThemeStore } from '@/stores/theme';
import { stickerSrc } from '@/features/stickers/catalog';
import { loadFacilitatorKey } from './facilitator-keys';
import { RoomClient, type InkMessage } from './RoomClient';

/** Card art rendered from the Climate Fresk PDF (see packages/shared climate-fresk-cards). */
export function cardImage(id: string, side: 'front' | 'back', small: boolean): string {
    return `/cards/adults-es/${id}-${side}${small ? '-sm' : ''}.webp`;
}

const CARD_VISUALS: CardVisual[] = ACTIVE_TEMPLATE.cards.map(({ id, title, number }) => ({
    id,
    title,
    number,
    front: cardImage(id, 'front', true),
    back: cardImage(id, 'back', true),
}));

declare global {
    interface Window {
        /** Dev-only diagnostics for e2e tests. */
        __mural?: {
            selfId: () => string | null;
            inspectCard: MuralEngine['inspectCard'];
            cardCount: () => number;
            inkStats: MuralEngine['inkStats'];
            engine: () => MuralEngine;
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
    const tools = useToolsStore();
    const theme = useThemeStore();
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
        scene.setStickerCatalog(stickerSrc);
        const syncSelected = () => {
            ui.selectedInfo = ui.selectedCardId ? scene.cardInfo(ui.selectedCardId) : null;
            ui.stickerInfo = ui.selectedStickerId ? scene.stickerInfo(ui.selectedStickerId) : null;
        };
        const syncParticipants = () =>
            scene.setParticipants(ui.participants.map((p) => ({ ...p })));

        c.on('status', (s) => (ui.status = s));
        c.on('state', (m) => {
            ui.applySnapshot(m);
            scene.setSelfId(m.selfId);
            syncParticipants();
            scene.setCards(m.cards);
            scene.setInk(m.strokes, m.connections, m.stickers);
            if (m.canvas) {
                ui.canvas = m.canvas;
                scene.setCanvas(m.canvas);
            }
            syncSelected();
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
        c.on('card', (m) => {
            scene.applyPlacement(m.card);
            if (m.card.id === ui.selectedCardId) syncSelected();
        });
        c.on('ink', (m) => {
            applyInk(scene, m);
            if (m.type === 'sticker:updated' && m.sticker.id === ui.selectedStickerId) {
                syncSelected();
            }
        });
        c.on('batch', (m) => {
            ui.applyBatch(m);
            scene.addCards(m.cards);
        });
        c.on('cursor', (m) => scene.setCursor(m.id, m.x, m.y));
        c.on('canvas', (m) => {
            ui.canvas = m.canvas;
            scene.setCanvas(m.canvas);
        });
        c.on('error', (m) => {
            if (m.code !== 'rate_limited') ui.lastError = m.code;
        });

        cleanups.push(
            scene.on('cardGrab', ({ id }) => c.grabCard(id)),
            scene.on('cardDrag', ({ id, x, y }) => c.sendCardMove(id, x, y)),
            scene.on('cardDrop', ({ id, x, y, rotation }) => c.releaseCard(id, x, y, rotation)),
            scene.on('pointerMove', ({ x, y }) => c.sendCursor(x, y)),
            scene.on('strokeStart', ({ id, tool, color, size, x, y }) =>
                c.startStroke(id, tool, color, x, y, size),
            ),
            scene.on('strokePoints', ({ id, points }) => c.addStrokePoints(id, points)),
            scene.on('strokeEnd', ({ id }) => c.endStroke(id)),
            scene.on('erase', ({ strokes, connections, stickers }) => {
                strokes.forEach((id) => c.removeStroke(id));
                connections.forEach((id) => c.removeConnection(id));
                stickers.forEach((id) => c.removeSticker(id));
            }),
            scene.on('select', ({ selection }) => {
                ui.selectedCardId = selection?.kind === 'card' ? selection.id : null;
                ui.selectedStickerId = selection?.kind === 'sticker' ? selection.id : null;
                syncSelected();
            }),
            scene.on('stickerPlace', ({ id, kind, x, y, scale, rotation, note }) =>
                c.addSticker(id, kind, x, y, scale, rotation, note),
            ),
            scene.on('noteEdit', (edit) => (ui.noteEditing = edit)),
            scene.on('stickerMove', ({ id, x, y, final }) => c.moveSticker(id, x, y, final)),
        );
        scene.setTool(tools.effectiveTool, tools.color, tools.size, tools.shapeStyle);
        scene.setSticker(tools.stickerKind, tools.stickerScale);
        scene.setNoteColor(tools.noteColor);
        scene.setTheme(theme.theme);

        if (import.meta.env.DEV) {
            window.__mural = {
                selfId: () => ui.selfId,
                inspectCard: (id) => scene.inspectCard(id),
                cardCount: () => scene.cardCount(),
                inkStats: () => scene.inkStats(),
                engine: () => scene,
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
        () => [tools.effectiveTool, tools.color, tools.size, tools.shapeStyle] as const,
        ([tool, color, size, style]) => engine.value?.setTool(tool, color, size, style),
    );

    watch(
        () => tools.noteColor,
        (c) => engine.value?.setNoteColor(c),
    );

    watch(
        () => theme.theme,
        (t) => engine.value?.setTheme(t),
    );

    watch(
        () => [tools.stickerKind, tools.stickerScale] as const,
        ([kind, scale]) => engine.value?.setSticker(kind, scale),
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
        /** Turns the card over on everyone's mural. */
        flipCard: (id: string) => client?.flipCard(id),
        /** Resizes the card on everyone's mural (the server clamps it). */
        scaleCard: (id: string, scale: number) => client?.scaleCard(id, scale),
        /** Turns the card on everyone's mural by `delta` radians. */
        rotateCard: (id: string, delta: number) => {
            const info = engine.value?.cardInfo(id);
            if (info) client?.rotateCard(id, info.rotation + delta);
        },
        /** Resizes / turns a sticker on everyone's mural. */
        transformSticker: (id: string, scale: number, rotation: number) => {
            client?.transformSticker(id, scale, rotation);
            ui.stickerInfo = { scale, rotation };
        },
        /** Raises a sticker above every other table object. */
        raiseSticker: (id: string) => {
            const p = engine.value?.stickerPosition(id);
            if (p) client?.moveSticker(id, p.x, p.y, true);
        },
        removeSticker: (id: string) => {
            engine.value?.removeSticker(id);
            client?.removeSticker(id);
        },
        /** Live preview of a post-it while typing (local only). */
        previewNote: (id: string, text: string) => engine.value?.previewNote(id, text),
        /** Saves a post-it / text box text for everyone. */
        saveNote: (id: string, text: string) => {
            engine.value?.previewNote(id, text);
            client?.setStickerText(id, text);
        },
        editNote: (id: string) => engine.value?.editNote(id),
        isNote: (id: string) => engine.value?.isNote(id) ?? false,
        /** Changes the canvas size / paper for everyone. */
        setCanvas: (canvas: Canvas) => {
            ui.canvas = canvas;
            engine.value?.setCanvas(canvas);
            client?.setCanvas(canvas);
        },
        /** Removes our last stroke or sticker. */
        undo: () => engine.value?.undo() ?? false,
        /** Clears the local selection. */
        deselect: () => engine.value?.select(null),
    };
}

function applyInk(scene: MuralEngine, m: InkMessage): void {
    switch (m.type) {
        case 'drawing:started':
            return scene.startRemoteStroke(m.strokeId, m.tool, m.color, m.x, m.y, m.size ?? 1);
        case 'drawing:updated':
            return scene.appendRemoteStroke(m.strokeId, m.points);
        case 'drawing:committed':
            return scene.commitStroke(m.stroke);
        case 'drawing:discarded':
        case 'drawing:removed':
            return scene.removeStroke(m.strokeId);
        case 'connection:created':
            return scene.addConnection(m.connection, m.fromStroke);
        case 'connection:removed':
            return scene.removeConnection(m.connectionId);
        case 'sticker:updated':
            return scene.applySticker(m.sticker);
        case 'sticker:removed':
            return scene.removeSticker(m.stickerId);
    }
}
