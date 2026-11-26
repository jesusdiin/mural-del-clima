import { cva, type VariantProps } from 'class-variance-authority';

export { default as Button } from './Button.vue';

export const buttonVariants = cva(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-[color,background-color,box-shadow,transform] active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
    {
        variants: {
            variant: {
                default:
                    'bg-primary text-primary-foreground shadow-[0_2px_0_0_oklch(0.18_0.02_55)] hover:bg-primary/90',
                accent: 'bg-accent text-accent-foreground shadow-[0_2px_0_0_oklch(0.55_0.14_45)] hover:bg-accent/90',
                outline: 'border bg-card shadow-xs hover:bg-secondary',
                ghost: 'hover:bg-secondary',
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
