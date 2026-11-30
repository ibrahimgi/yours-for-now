import * as LabelPrimitive from '@radix-ui/react-label'
import { cn } from '@/lib/utils'

function Label({ className, ...props }) {
  return <LabelPrimitive.Root data-slot="label" className={cn('flex select-none items-center gap-1.5 text-[13px] font-semibold text-foreground', className)} {...props} />
}

export { Label }
