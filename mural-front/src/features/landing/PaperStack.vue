<!-- Decorative: Climate Fresk cards fanned on kraft paper with HxNF stickers. -->
<template>
    <figure class="stack m-0 flex flex-col gap-3" aria-hidden="true">
        <div
            class="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-foreground/60 bg-kraft shadow-[inset_0_0_80px_rgba(70,45,20,0.3),0_0_32px_-6px_rgb(11_227_64/0.45)]"
        >
            <div class="paper-grain absolute inset-0 opacity-40" />
            <img :src="`/cards/adults-es/c01-front-sm.webp`" alt="" class="c c1" />
            <img :src="`/cards/adults-es/c05-front-sm.webp`" alt="" class="c c2" />
            <img :src="`/cards/adults-es/c13-front-sm.webp`" alt="" class="c c3" />
            <img :src="`/cards/adults-es/c21-front-sm.webp`" alt="" class="c c4" />
            <img :src="`/cards/adults-es/c07-front-sm.webp`" alt="" class="c c5" />
            <img :src="`/stickers/hxnf/stickerhxnf.webp`" alt="" class="s s1" />
            <img :src="`/stickers/futuro/futuro-2.webp`" alt="" class="s s2" />
            <img :src="`/brand/hand-2.webp`" alt="" class="hand" />
        </div>
        <figcaption class="text-xs tracking-wider text-foreground">
            42 cartas · 5 lotes · en tiempo real
        </figcaption>
    </figure>
</template>

<style scoped>
.c,
.s,
.hand {
    position: absolute;
    height: auto;
    transition: transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1);
    pointer-events: none;
}
.c {
    width: 46%;
    border-radius: 6px;
    box-shadow: 3px 6px 14px rgba(40, 25, 10, 0.45);
}
.c1 {
    left: 6%;
    top: 8%;
    transform: rotate(-9deg);
}
.c2 {
    left: 40%;
    top: 5%;
    transform: rotate(5deg);
}
.c3 {
    left: 8%;
    top: 40%;
    transform: rotate(4deg);
}
.c4 {
    left: 44%;
    top: 36%;
    transform: rotate(-4deg);
}
.c5 {
    left: 24%;
    top: 62%;
    transform: rotate(-1deg);
}
.s {
    width: 17%;
    filter: drop-shadow(2px 3px 3px rgba(0, 0, 0, 0.35));
}
.s1 {
    right: 4%;
    top: 4%;
    transform: rotate(12deg);
}
.s2 {
    left: 3%;
    bottom: 5%;
    transform: rotate(-10deg);
}
.hand {
    width: 24%;
    right: 3%;
    bottom: 2%;
    transform: rotate(-8deg);
}
@media (prefers-reduced-motion: no-preference) {
    .stack:hover .c1 {
        transform: translate(-6%, -4%) rotate(-13deg);
    }
    .stack:hover .c2 {
        transform: translate(6%, -4%) rotate(9deg);
    }
    .stack:hover .c3 {
        transform: translate(-6%, 2%) rotate(7deg);
    }
    .stack:hover .c4 {
        transform: translate(6%, 2%) rotate(-7deg);
    }
    .stack:hover .c5 {
        transform: translateY(5%) rotate(-2deg);
    }
    .stack:hover .hand {
        transform: translate(-4%, -6%) rotate(-12deg);
    }
}
.paper-grain {
    background-image:
        repeating-linear-gradient(8deg, rgba(90, 60, 30, 0.12) 0 1px, transparent 1px 7px),
        repeating-linear-gradient(-4deg, rgba(240, 215, 170, 0.18) 0 1px, transparent 1px 11px);
}
</style>
