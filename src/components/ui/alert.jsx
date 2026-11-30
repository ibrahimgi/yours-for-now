import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const alertVariants = cva(
  'relative grid w-full grid-cols-[auto_1fr] items-start gap-x-3 gap-y-0.5 rounded-2xl border px-4 py-3.5 text-[13px] leading-snug [&>svg]:mt-px [&>svg]:size-[18px]',
  {
    variants: {
      variant: {
        default: 'border-border bg-card text-foreground [&>svg]:text-muted-foreground',
        info: 'border-transparent bg-secondary text-foreground [&>svg]:text-primary',
        success: 'border-transparent bg-aqua-soft text-accent-foreground [&>svg]:text-primary',
        warning: 'border-transparent bg-sun-soft text-sun-ink [&>svg]:text-sun-ink',
        destructive: 'border-destructive/20 bg-[#fdf0ee] text-[#8f2219] [&>svg]:text-destructive',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

function Alert({ className, variant, ...props }) {
  return <div data-slot="alert" role={variant === 'destructive' ? 'alert' : 'status'} className={cn(alertVariants({ variant }), className)} {...props} />
}
function AlertTitle({ className, ...props }) {
  return <div data-slot="alert-title" className={cn('col-start-2 font-semibold', className)} {...props} />
}
function AlertDescription({ className, ...props }) {
  return <div data-slot="alert-description" className={cn('col-start-2 opacity-90', className)} {...props} />
}

export { Alert, AlertTitle, AlertDescription }
