/**
 * What an approval request's page says: the facts first, the rest folded.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { PlayIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"

import { Detail, Details, Fact, Facts } from "../../../components/Facts.tsx"
import { AppLink } from "../../../components/RecordLinks.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useNow } from "../../../hooks/useNow.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import type { Approval } from "../model/approval.ts"
import { expired } from "../model/approvalActions.ts"

/**
 * The request's status, app and deadline.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApprovalFacts({ row: approval }: { row: Approval }) {
  const format = useFormat()
  const late = expired(approval, useNow())

  return (
    <Facts>
      <Fact label="Status">
        <StatusValue name={late ? "Expired" : approval.status} />
      </Fact>
      <Fact label="Application">
        <AppLink app={approval.app} />
      </Fact>
      <Fact label={late ? "Expired" : "Answer by"}>
        <time title={format.dateTime(approval.expires, { seconds: true })}>
          {display("expires", approval.expires, format)}
        </time>
      </Fact>
    </Facts>
  )
}

/**
 * The link to the run that waits for the answer.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApprovalRun({ approval }: { approval: Approval }) {
  const { href } = useScreen()
  if (!approval.run) return null

  return (
    <a className={buttonVariants({ variant: "secondary", size: "sm" })} href={href("runs", approval.run)}>
      <PlayIcon size={14} />View run
    </a>
  )
}

/**
 * The request's IDs.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApprovalDetails({ row: approval }: { row: Approval }) {
  return (
    <Details>
      <Detail label="Job">{approval.job}</Detail>
      <Detail label="Request ID">
        <Identifier value={approval.id} />
      </Detail>
      {approval.run && (
        <Detail label="Run ID">
          <Identifier value={approval.run} />
        </Detail>
      )}
    </Details>
  )
}
