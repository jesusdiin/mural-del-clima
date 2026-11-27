import { cva, type VariantProps } from 'class-variance-authority';

export { default as Button } from './Button.vue';

export const buttonVariants = cva(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-[color,background-color,box-shadow,transform] active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
    {
        variants: {
            variant: {
                default: 'bg-hx-green text-black hover:shadow-(--glow) hover:brightness-110',
                accent: 'bg-hx-lime text-black hover:shadow-[0_0_18px_-2px_var(--hx-lime)] hover:brightness-105',
                outline:
                    'border border-border bg-black/40 text-foreground hover:border-hx-green hover:text-hx-lime',
                ghost: 'text-foreground hover:bg-white/10 hover:text-hx-lime',
            },
            size: {
                default: 'h-10 px-4 py-2',
                sm: 'h-8 rounded-md gap-1.5 px-3',
                lg: 'h-12 rounded-lg px-6 text-base',
                icon: 'size-9',
            },
        },
        defaultVariants: { variant: 'default', size: 'default' },
    },
);

export type ButtonVariants = VariantProps<typeof buttonVariants>;
