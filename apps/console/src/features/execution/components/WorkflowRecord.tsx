/**
 * What a workflow's page says around its runs: the facts first, the rest folded.
 * @stability unstable
 * @since 0.0.1
 */
import type { Job } from "@envoyos/api/Workflows"
import { useFormat } from "@envoyos/ui/format-provider"

import { Detail, Details, Fact, Facts } from "../../../components/Facts.tsx"
import { AppLink } from "../../../components/RecordLinks.tsx"

/**
 * The workflow's app and its limits: runs at once, tries and time.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WorkflowFacts({ row: job }: { row: typeof Job.Type }) {
  const format = useFormat()

  return (
    <Facts>
      <Fact label="Application">
        <AppLink app={job.app} />
      </Fact>
      <Fact label="Runs at once">{format.number(job.concurrency)}</Fact>
      <Fact label="Tries">{format.number(job.attempts)}</Fact>
      <Fact label="Time limit">{format.duration(job.timeout)}</Fact>
    </Facts>
  )
}

/**
 * The workflow's internal name, version and queue group.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WorkflowDetails({ row: job }: { row: typeof Job.Type }) {
  return (
    <Details>
      <Detail label="Job">{job.name}</Detail>
      <Detail label="Version">{job.version}</Detail>
      <Detail label="Queue">{job.group}</Detail>
      <Detail label="Priority">{job.priority}</Detail>
    </Details>
  )
}
