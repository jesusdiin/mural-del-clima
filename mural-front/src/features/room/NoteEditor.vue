<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useRoomUiStore } from '@/stores/room-ui';

const emit = defineEmits<{
    preview: [id: string, text: string];
    save: [id: string, text: string];
}>();

const ui = useRoomUiStore();
const { noteEditing } = storeToRefs(ui);
const draft = ref('');
const area = ref<HTMLTextAreaElement | null>(null);

watch(noteEditing, async (edit) => {
    if (!edit) return;
    draft.value = edit.text;
    await nextTick();
    area.value?.focus();
    area.value?.select();
});

function onInput(): void {
    if (noteEditing.value) emit('preview', noteEditing.value.id, draft.value);
}

function save(): void {
    const edit = noteEditing.value;
    if (!edit) return;
    noteEditing.value = null;
    emit('save', edit.id, draft.value.slice(0, 600));
}

function cancel(): void {
    const edit = noteEditing.value;
    if (!edit) return;
    noteEditing.value = null;
    emit('preview', edit.id, edit.text);
}

function onKey(e: KeyboardEvent): void {
    e.stopPropagation(); // typing must not trigger tool shortcuts
    if (e.key === 'Escape') cancel();
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save();
}
</script>

<template>
    <div
        v-if="noteEditing"
        class="hud-panel pointer-events-auto absolute z-20 flex flex-col gap-2 p-2"
        :style="{
            left: `${Math.max(8, noteEditing.x - 170)}px`,
            top: `${Math.max(64, noteEditing.y - 90)}px`,
            width: '340px',
        }"
        data-testid="note-editor"
    >
        <p class="term-label">{{ noteEditing.kind === 'note' ? 'Post-it' : 'Texto' }}</p>
        <textarea
            ref="area"
            v-model="draft"
            rows="4"
            maxlength="600"
            class="w-full resize-none rounded-lg border-2 border-border p-2 text-base outline-none focus:border-hx-blue"
            :style="
                noteEditing.kind === 'note'
                    ? { background: noteEditing.color, color: '#000' }
                    : { background: 'var(--card)', color: 'var(--foreground)' }
            "
            placeholder="Escribe aquí…"
            aria-label="Texto"
            @input="onInput"
            @keydown="onKey"
        />
        <div class="flex items-center justify-between gap-2">
            <span class="text-xs text-muted-foreground">Ctrl+Enter para guardar</span>
            <div class="flex gap-1">
                <button type="button" class="hx-btn ghost !py-1" @click="cancel">Cancelar</button>
                <button type="button" class="hx-btn !py-1" data-testid="note-save" @click="save">
                    Guardar
                </button>
            </div>
        </div>
    </div>
</template>
