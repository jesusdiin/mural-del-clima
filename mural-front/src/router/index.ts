import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import { parseRoomCode } from '@mural/shared';

const routes: RouteRecordRaw[] = [
    {
        path: '/',
        name: 'landing',
        component: () => import('@/features/landing/LandingPage.vue'),
    },
    {
        path: '/room/:code',
        name: 'room',
        component: () => import('@/features/room/RoomPage.vue'),
        props: (route) => ({ code: parseRoomCode(route.params.code) }),
        beforeEnter: (to) => {
            const code = parseRoomCode(to.params.code);
            if (!code) return { name: 'landing', query: { error: 'invalid_code' } };
            // Normalise lowercase / padded codes in the URL.
            if (code !== to.params.code) return { name: 'room', params: { code } };
            return true;
        },
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
];

export const router = createRouter({
    history: createWebHistory(),
    routes,
});
