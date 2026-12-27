/**
 * Move one app to another version: what is new, what it asks for and one button.
 * @stability unstable
 * @since 0.0.1
 */
import { AppMark } from "@envoyos/react-host/AppLabel"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@envoyos/ui/dialog"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useEffect, useState } from "react"

import { humanize } from "../../../lib/humanize.ts"
import { SettingsForm } from "../../platform/components/ApplicationSettings.tsx"
import { TrustReview } from "../../platform/components/TrustReview.tsx"
import { restoring } from "../../platform/model/installation.ts"
import type { HostRequest } from "../hooks/useHostRequest.ts"
import { reviewOf, type VersionChange } from "../model/appUpdate.ts"

const verbs = { update: "Update", rollback: "Go back" }

function Names({ title, names }: { title: string; names: ReadonlyArray<string> }) {
  if (!names.length) return null

  return (
    <div className="grid gap-1">
      <h3 className="font-medium text-fg">{title}</h3>
      <ul className="list-disc ps-4 text-fg-muted">
        {names.map((name) => <li key={name} title={name}>{humanize(name.replaceAll(".", " "))}</li>)}
      </ul>
    </div>
  )
}

/**
 * Asks the host to review `change` when it opens, then applies the reviewed version on confirmation.
 * @internal
 */
export function AppUpdateDialog({ change, name, requests, close }: {
  change: VersionChange
  name: string
  requests: HostRequest
  close: () => void
}) {
  const { host, disabled, answer, send } = requests
  const [asked, ask] = useState(false)
  const [applying, apply] = useState(false)

  const plan = reviewOf(host, change)
  const own = asked ? answer : undefined
  const failed = own?.phase === "failed" ? own.message : undefined
  const verb = verbs[change.kind]
  const busy = !!host && restoring(host, plan?.id ?? "")

  useEffect(() => {
    if (asked || disabled) return

    ask(true)
    send(change.review)
  }, [asked, disabled, change, send])

  const done = applying && own?.request.action === "apply" && own.phase === "complete"
  useEffect(() => {
    if (done) close()
  }, [done, close])

  const cancel = () => {
    if (plan && !applying && !disabled) send({ action: "decline", approval: plan.approval })
    close()
  }

  const added = plan?.grants.filter((grant) => !plan.previous.includes(grant)) ?? []
  const removed = plan?.previous.filter((grant) => !plan.grants.includes(grant)) ?? []

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) cancel()
      }}
    >
      <DialogContent className="sm:w-[440px]">
        <SettingsForm
          // A new plan can ask for other settings, so its form starts over.
          key={plan?.approval ?? "waiting"}
          className="flex min-h-0 flex-col"
          fields={plan?.fields ?? []}
          configured={host?.managed.find((app) => app.slug === change.slug)?.configured ?? []}
          publisher={!plan || plan.official ? undefined : plan.publisher}
          onSubmit={(settings) => {
            if (!plan || disabled) return

            apply(true)
            send({ action: "apply", approval: plan.approval, publisher: plan.publisher, settings })
          }}
        >
          {({ inputs }) => (
            <>
              <header className="flex items-center gap-3 px-5 pt-5 pr-12 pb-4">
                <AppMark app={change.slug} large />
                <div className="grid min-w-0 gap-0.5">
                  <DialogTitle>
                    {change.kind === "update"
                      ? `Update ${name} to ${change.version}?`
                      : `Go back to ${name} ${change.version}?`}
                  </DialogTitle>
                  <DialogDescription>
                    {change.kind === "update"
                      ? "It’s away for a minute. If the update fails, the version you have comes back."
                      : "Your data stays. If this version can’t read it, the one you have comes back."}
                  </DialogDescription>
                </div>
              </header>
              <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
                {change.notes && <p className="whitespace-pre-wrap text-fg-muted wrap-anywhere">{change.notes}</p>}
                {plan ?
                  (
                    <>
                      <Names title="It asks for" names={added} />
                      <Names title="It no longer needs" names={removed} />
                      {inputs}
                      <Disclosure label="Details">
                        <TrustReview plan={plan} />
                      </Disclosure>
                    </>
                  ) :
                  !failed && (
                    <div role="status" aria-label="Checking this version">
                      <SkeletonBox width="60%" height={14} />
                    </div>
                  )}
                {failed && <Alert announce tone="danger">{failed}</Alert>}
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={cancel}>
                  {applying && !failed ? "Close" : "Cancel"}
                </Button>
                {failed && !plan
                  ? <Button type="button" disabled={disabled} onClick={() => send(change.review)}>Try again</Button>
                  : (
                    <Button
                      type="submit"
                      loading={applying && !failed}
                      disabled={!plan || disabled || busy}
                    >
                      {verb}
                    </Button>
                  )}
              </DialogFooter>
            </>
          )}
        </SettingsForm>
      </DialogContent>
    </Dialog>
  )
}
