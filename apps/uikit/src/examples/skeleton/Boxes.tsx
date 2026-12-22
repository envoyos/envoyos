/**
 * Skeleton example: a loading list drawn from single skeleton boxes.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox, SkeletonProvider } from "@envoyos/ui/skeleton"

const ROW_WIDTHS = [160, 128, 184] as const

/**
 * A loading list drawn from single skeleton boxes.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Boxes() {
  return (
    <SkeletonProvider>
      <ul className="w-full max-w-[400px] overflow-hidden rounded-xl bg-bg shadow-card">
        {ROW_WIDTHS.map((width) => (
          <li
            key={width}
            className="flex h-16 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
          >
            <SkeletonBox width={36} height={36} radius="50%" />
            <div className="flex flex-1 flex-col gap-2">
              <SkeletonBox width={width} height={14} />
              <SkeletonBox width={96} height={12} />
            </div>
            <SkeletonBox width={56} height={24} radius={12} />
          </li>
        ))}
      </ul>
    </SkeletonProvider>
  )
}
