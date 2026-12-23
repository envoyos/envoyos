/**
 * Runs view.
 * @stability unstable
 * @since 0.0.1
 */
import { useSearch } from "@tanstack/react-router"

import { Collection } from "../../../components/Collection.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { runsAtom } from "../atoms/runs.ts"
import { ExecutionSkeleton } from "../components/ExecutionSkeleton.tsx"
import { RunVolume } from "../components/RunVolume.tsx"
import { runList } from "../model/listings.ts"

/**
 * Show execution volume with run history, one server page at a time.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RunsScreen() {
  const { before = "" } = useSearch({ from: "/_app/runs/" })

  return (
    <QueryState atom={runsAtom(before)} name="your runs" pending={<ExecutionSkeleton />}>
      {({ items, next }) => (
        <Collection
          listing={runList}
          rows={items}
          next={next}
          summary={(filters) => <RunVolume runs={items} queue={false} more={next !== null} {...filters} />}
        />
      )}
    </QueryState>
  )
}
