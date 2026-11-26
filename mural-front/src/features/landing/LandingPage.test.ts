import { describe, expect, it, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import LandingPage from './LandingPage.vue';

function setup() {
    const pinia = createPinia();
    setActivePinia(pinia);
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/', component: LandingPage },
            { path: '/room/:code', name: 'room', component: { template: '<div />' } },
        ],
    });
    return { pinia, router };
}

describe('LandingPage', () => {
    beforeEach(() => localStorage.clear());

    it('validates the join code locally before calling the server', async () => {
        const { pinia, router } = setup();
        await router.push('/');
        const wrapper = mount(LandingPage, { global: { plugins: [pinia, router] } });

        await wrapper.get('[data-testid="join-code"]').setValue('10O');
        await wrapper.get('form').trigger('submit');
        await flushPromises();

        expect(wrapper.get('[role="alert"]').text()).toContain('6 caracteres');
        expect(router.currentRoute.value.path).toBe('/');
    });

    it('disables actions when the name is empty', async () => {
        const { pinia, router } = setup();
        await router.push('/');
        const wrapper = mount(LandingPage, { global: { plugins: [pinia, router] } });

        await wrapper.get('[data-testid="name-input"]').setValue('   ');
        expect(wrapper.get('[data-testid="create-room"]').attributes('disabled')).toBeDefined();
    });
});
