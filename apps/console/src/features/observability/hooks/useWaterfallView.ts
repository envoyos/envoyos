/**
 * How the owner looks at a trace's steps: their order, zoom, folds and whether the step's details show.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react-host/Preferences"
import { useState } from "react"

/**
 * The view of one trace.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type WaterfallView = ReturnType<typeof useWaterfallView>

function useSwitch(key: string) {
  const [value, set] = usePreference(key, "off")

  return [value === "on", (on: boolean) => set(on ? "on" : "off")] as const
}

/**
 * Order, database filter and zoom hold for every trace. Folds and column width belong to the open one.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useWaterfallView() {
  const [longestFirst, setLongestFirst] = useSwitch("traces.sort")
  const [database, setDatabase] = useSwitch("traces.database")
  const [zoom, setZoom] = useSwitch("traces.zoom")
  const [details, setDetails] = useState(true)
  const [wide, setWide] = useState(false)
  const [folds, setFolds] = useState<ReadonlySet<unknown>>(new Set())

  return {
    longestFirst,
    setLongestFirst,
    database,
    setDatabase,
    zoom,
    setZoom,
    details,
    setDetails,
    wide,
    setWide,
    folds,
    setFolds
  }
}
