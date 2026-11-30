import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'

// shadcn/ui Button, with a pill shape and a built-in loading state.
const buttonVariants = cva(
  'relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-[background-color,box-shadow,transform,color] duration-200 active:scale-[.98] disabled:pointer-events-none disabled:opacity-45 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-[0_1px_2px_rgb(0_73_76/.25),inset_0_1px_0_rgb(255_255_255/.12)] hover:bg-teal-deep',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-[#e3e9e9]',
        outline: 'border border-input bg-card text-foreground shadow-xs hover:bg-secondary',
        ghost: 'text-foreground hover:bg-secondary',
        accent: 'bg-tangerine text-[#2b1700] shadow-[0_1px_2px_rgb(138_71_0/.25),inset_0_1px_0_rgb(255_255_255/.25)] hover:bg-[#f58b00]',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-[#b02f24]',
        link: 'h-auto rounded-md px-0 text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-11 px-5',
        sm: 'h-9 px-4 text-[13px]',
        lg: 'h-[52px] px-6 text-[15px]',
        icon: 'size-10',
        'icon-sm': 'size-9',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

function Spinner() {
  return (
    <span className="flex items-center gap-1" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <i key={i} className="size-1.5 rounded-full bg-current opacity-80" style={{ animation: `pop .9s ${i * 0.15}s ease-in-out infinite alternate` }} />
      ))}
    </span>
  )
}

function Button({ className, variant, size, asChild = false, loading, loadingText, children, disabled, ...props }) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      aria-busy={loading || undefined}
      disabled={loading || disabled}
      {...props}
    >
      {loading ? (
        <>
          <Spinner />
          <span className="sr-only">{loadingText || 'Working…'}</span>
        </>
      ) : (
        children
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
