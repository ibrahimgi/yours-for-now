import { cn } from '@/lib/utils'

function Skeleton({ className, ...props }) {
  return <div data-slot="skeleton" className={cn('skeleton-shine rounded-lg bg-[#e6ecec]', className)} {...props} />
}

export { Skeleton }
