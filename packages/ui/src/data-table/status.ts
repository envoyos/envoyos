/**
 * What the DataTable's status region says after a search or a selection change.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useRef, useState } from "react"

import { useFormat } from "../format-provider.tsx"
import { useUiLabels } from "../labels.tsx"

/**
 * The message for the DataTable's status region: the row count once a search settles, and the count after the
 * selection changes. Whichever changed last is spoken. Nothing is said on mount.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useTableStatus({ query, filteredCount, selectedCount }: {
  readonly query: string
  readonly filteredCount: number
  readonly selectedCount: number
}): string {
  const labels = useUiLabels()
  const format = useFormat()
  const [message, setMessage] = useState("")
  const searched = useRef(query)
  const counted = useRef(selectedCount)

  useEffect(() => {
    if (searched.current === query) return

    searched.current = query
    setMessage(
      labels.rowCount?.(filteredCount) ??
        format.number(filteredCount) + (filteredCount === 1 ? " row" : " rows")
    )
  }, [filteredCount, format, labels, query])

  useEffect(() => {
    if (counted.current === selectedCount) return

    counted.current = selectedCount
    setMessage(labels.selectedCount?.(selectedCount) ?? format.number(selectedCount) + " selected")
  }, [format, labels, selectedCount])

  return message
}
