/**
 * How much each app stores, and the colour that names it on the Storage page.
 * @stability unstable
 * @since 0.0.1
 */
import type { StorageAllocation } from "@envoyos/api/Dashboard"

/**
 * One app's storage as the server reports it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Allocation = typeof StorageAllocation.Type

/**
 * One app's share of its limit.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface StorageUse {
  readonly allocation: Allocation
  /** Stored bytes plus the bytes held for pending uploads, which is what the limit counts. */
  readonly used: number
  /** The used part of the limit, from 0 to 1. `undefined` when the app has no limit, so it cannot store files. */
  readonly ratio: number | undefined
  /** At least 90% of the limit is used. */
  readonly nearlyFull: boolean
  /** The background class of the app's colour. */
  readonly color: string
}

// The largest apps get a colour each. The rest share one, because more colours than this cannot be told apart.
const colors = ["bg-chart-1", "bg-chart-3", "bg-sun", "bg-chart-2", "bg-sky"] as const

/**
 * The colour of every app after the largest ones.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const otherColor = "bg-icon-muted"

const nearlyFullAt = 0.9

/**
 * One app's use of its limit, without a colour of its own.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function storageUse(allocation: Allocation, color: string = colors[0]): StorageUse {
  const used = allocation.bytes + allocation.reserved
  const ratio = allocation.limit > 0 ? Math.min(1, used / allocation.limit) : undefined

  return { allocation, used, ratio, nearlyFull: ratio !== undefined && ratio >= nearlyFullAt, color }
}

/**
 * Every app, largest first, each with its colour.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function storageUses(allocations: ReadonlyArray<Allocation>): ReadonlyArray<StorageUse> {
  const size = ({ bytes, reserved }: Allocation) => bytes + reserved

  return [...allocations]
    .sort((a, b) => size(b) - size(a) || a.app.localeCompare(b.app))
    .map((allocation, index) => storageUse(allocation, colors[index] ?? otherColor))
}
