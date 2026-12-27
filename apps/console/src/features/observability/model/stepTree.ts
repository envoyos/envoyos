/**
 * The order of a trace's steps: each under the step that started it, or by how long they took.
 * @stability unstable
 * @since 0.0.1
 */
import type { Signal } from "./signal.ts"
import { elapsed } from "./traceTiming.ts"

/**
 * The steps to draw, top to bottom. `branches` says for each level above a step whether that level continues below
 * it, which decides its guide lines. `children` maps a span ID to the steps it started.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface StepTree {
  readonly steps: ReadonlyArray<Signal>
  readonly branches: ReadonlyMap<Signal, ReadonlyArray<boolean>>
  readonly children: ReadonlyMap<unknown, ReadonlyArray<Signal>>
}

/**
 * Order `rows`. Steps below a folded step are left out. A step whose parent is not in `rows` becomes a top level step,
 * so a filtered or incomplete trace still shows everything it has.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function stepTree(
  rows: ReadonlyArray<Signal>,
  { longestFirst, folds }: { longestFirst: boolean; folds: ReadonlySet<unknown> }
): StepTree {
  const ordered = rows.toSorted((a, b) => Number(a.at) - Number(b.at))
  const ids = new Set(ordered.map((row) => row.span).filter(Boolean))
  const nested = (row: Signal) => !!row.parent && ids.has(row.parent)

  const children = new Map<unknown, Array<Signal>>()
  for (const row of ordered) {
    if (!nested(row)) continue

    const group = children.get(row.parent) ?? []
    group.push(row)
    children.set(row.parent, group)
  }

  const branches = new Map<Signal, ReadonlyArray<boolean>>()
  if (longestFirst) return { steps: ordered.toSorted((a, b) => elapsed(b) - elapsed(a)), branches, children }

  const steps: Array<Signal> = []
  const visited = new Set<Signal>()

  function visit(row: Signal, path: ReadonlyArray<boolean> = [], hidden = false) {
    if (visited.has(row)) return

    visited.add(row)
    if (!hidden) {
      branches.set(row, path)
      steps.push(row)
    }

    const group = children.get(row.span)
    group?.forEach((child, index) => {
      visit(child, [...path, index < group.length - 1], hidden || folds.has(row.span))
    })
  }

  for (const row of ordered) if (!nested(row)) visit(row)
  // Steps that name each other as parent have no top level step, so they start one of their own.
  for (const row of ordered) visit(row)

  return { steps, branches, children }
}
