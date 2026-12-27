/**
 * What a run's page says around its steps: the facts first, the rest folded.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"

import { Detail, Details, Fact, Facts } from "../../../components/Facts.tsx"
import { AppLink } from "../../../components/RecordLinks.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useNow } from "../../../hooks/useNow.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import type { Run } from "../model/run.ts"
import { pending, unfinished } from "../model/runStatus.ts"
import { runStatusKinds } from "../model/statusKinds.ts"

/**
 * The run's status, app, start and how long it took, or has waited or run so far.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RunFacts({ row: run }: { row: Run }) {
  const format = useFormat()
  const now = useNow()
  const waiting = pending(run.status)
  const open = unfinished(run.status)

  return (
    <Facts>
      <Fact label="Status">
        <StatusValue name={run.status} kind={runStatusKinds[run.status]} />
      </Fact>
      <Fact label="Application">
        <AppLink app={run.app} />
      </Fact>
      <Fact label={waiting ? "Added" : "Started"}>
        <time title={format.dateTime(run.created, { seconds: true })}>{display("created", run.created, format)}</time>
      </Fact>
      <Fact label={waiting ? "Waiting for" : open ? "Running for" : "Took"}>
        {format.duration((open ? now : run.updated) - run.created)}
      </Fact>
    </Facts>
  )
}

/**
 * The run's ID, version, retries and the app that called it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RunDetails({ row: run, trace }: { row: Run; trace: string }) {
  const format = useFormat()
  const { href } = useScreen()

  return (
    <Details>
      <Detail label="Run ID">
        <Identifier value={run.id} />
      </Detail>
      {trace && (
        <Detail label="Trace ID">
          <Identifier value={trace} href={href("traces", trace)} />
        </Detail>
      )}
      <Detail label="Job">{run.job}</Detail>
      {typeof run.version === "number" && <Detail label="Version">{run.version}</Detail>}
      <Detail label="Attempt">{run.generation}</Detail>
      <Detail label="Last update">{display("updated", run.updated, format)}</Detail>
      {run.caller && (
        <Detail label="Called by">
          {run.caller.app
            ? (
              <a className="focus-ring hover:underline" href={href("applications", run.caller.app)}>
                {run.caller.name ?? run.caller.app}
              </a>
            )
            : "An app that was removed"}
        </Detail>
      )}
    </Details>
  )
}
