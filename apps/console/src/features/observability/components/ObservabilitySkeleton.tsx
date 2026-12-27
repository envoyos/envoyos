/**
 * The observability pages' loading state. Route `pendingComponent`s are not code-split, so this module stays light.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"

import { useScreen } from "../../../hooks/useScreen.ts"
import { ListSkeleton } from "../../shell/components/PageSkeleton.tsx"
import type { Page } from "../../shell/model/pages.ts"
import { MetricCards, SignalCharts, TraceSkeleton } from "./SignalSkeletons.tsx"

// Metrics and Errors open on reading cards. Metrics adds its charts.
const cards: Partial<Record<Page, { readonly metrics: boolean }>> = {
  metrics: { metrics: true },
  errors: { metrics: false }
}

/**
 * The page skeleton, or the trace skeleton when the URL opens one trace.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ObservabilitySkeleton() {
  const { traceId } = useParams({ strict: false })
  const { view: { page }, name } = useScreen()

  const card = cards[page]

  if (card) return <MetricCards metrics={card.metrics} name={name} />

  if (traceId) return <TraceSkeleton />

  return <ListSkeleton above={<SignalCharts />} />
}
