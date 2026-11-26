<!-- Decorative: a few loose cards on kraft paper. Pure CSS, no assets. -->
<template>
    <div
        class="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-kraft shadow-[inset_0_0_80px_rgba(70,45,20,0.25)]"
        aria-hidden="true"
    >
        <div class="paper-grain absolute inset-0 opacity-40" />
        <div class="card left-[12%] top-[16%] -rotate-6 bg-[#f6e7b0]" />
        <div class="card left-[40%] top-[10%] rotate-3 bg-[#cfe8d5]" />
        <div class="card left-[64%] top-[22%] -rotate-2 bg-[#f4c9c0]" />
        <div class="card left-[24%] top-[52%] rotate-2 bg-[#c9dcf2]" />
        <div class="card left-[54%] top-[56%] -rotate-3 bg-[#e6d4f0]" />
        <svg class="absolute inset-0 size-full" viewBox="0 0 400 300" fill="none">
            <path
                d="M118 92 C 150 70, 170 70, 196 82"
                stroke="#3a2d1f"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-dasharray="1 7"
            />
            <path
                d="M226 96 C 250 110, 262 120, 268 132"
                stroke="#3a2d1f"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-dasharray="1 7"
            />
            <path
                d="M120 140 C 110 160, 112 170, 124 182"
                stroke="#3a2d1f"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-dasharray="1 7"
            />
        </svg>
    </div>
</template>

<style scoped>
.card {
    position: absolute;
    width: 22%;
    aspect-ratio: 200 / 260;
    border-radius: 8px;
    box-shadow:
        3px 5px 0 rgba(59, 42, 23, 0.18),
        0 1px 0 rgba(0, 0, 0, 0.06);
}
.card::before {
    content: '';
    position: absolute;
    inset: 6% 6% auto;
    height: 20%;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.55);
}
.paper-grain {
    background-image:
        repeating-linear-gradient(8deg, rgba(90, 60, 30, 0.12) 0 1px, transparent 1px 7px),
        repeating-linear-gradient(-4deg, rgba(240, 215, 170, 0.18) 0 1px, transparent 1px 11px);
}
</style>
