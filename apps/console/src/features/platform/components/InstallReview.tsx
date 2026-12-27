/**
 * The review of an app that needs an answer before it installs or updates: what it can do, one button, then its
 * progress and Open.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus, Review } from "@envoyos/protocol/Agent"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { Alert } from "@envoyos/ui/alert"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle
} from "@envoyos/ui/dialog"
import { ArrowUpRightIcon } from "@envoyos/ui/icons"
import { type ReactNode, useState } from "react"

import type { HostRequests } from "../hooks/useHostRequests.ts"
import type { NextRequest } from "../model/hostActions.ts"
import { restoring } from "../model/installation.ts"
import { choiceRequest, holdsChoices, installChoices } from "../model/installChoices.ts"
import { SettingsForm } from "./ApplicationSettings.tsx"
import { InstallOptions } from "./InstallOptions.tsx"
import { InstallProgress } from "./InstallProgress.tsx"
import { TrustReview } from "./TrustReview.tsx"

type Plan = typeof Review.Type

const verbOf = (plan: Plan) => plan.reinstall ? "Reinstall" : plan.update ? "Update" : "Install"

function Heading({ plan, title, children }: { plan: Plan; title: string; children: ReactNode }) {
  return (
    <header className="flex items-center gap-3 px-5 pt-5 pr-12 pb-4">
      <AppMark app={plan.slug} large />
      <div className="grid min-w-0 gap-0.5">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{children}</DialogDescription>
      </div>
    </header>
  )
}

function ReviewForm({ plan, host, requests, approve, close }: {
  plan: Plan
  host: typeof HostStatus.Type
  requests: HostRequests
  approve: () => void
  close: () => void
}) {
  const [choices, change] = useState(() => installChoices(plan))
  const { send, last } = requests
  const disabled = requests.disabled || restoring(host, plan.id)
  const verb = verbOf(plan)

  const install = (settings: Readonly<Record<string, string>>) => {
    if (disabled) return

    const apply = (approved: Plan) =>
      ({ action: "apply", approval: approved.approval, publisher: approved.publisher, settings }) as const
    // The host answers changed choices with a new plan. It must be for the release on screen, with these choices in it.
    const next: NextRequest = ({ review }) =>
      review?.digest === plan.digest && review.publisher === plan.publisher && holdsChoices(review, choices)
        ? apply(review)
        : undefined

    approve()
    if (holdsChoices(plan, choices)) send(apply(plan))
    else send(choiceRequest(plan, choices), next)
  }

  return (
    <SettingsForm
      className="flex min-h-0 flex-col"
      fields={plan.fields}
      configured={host.managed.find((item) => item.id === plan.id)?.configured ?? []}
      publisher={plan.official ? undefined : plan.publisher}
      onSubmit={install}
    >
      {({ inputs }) => (
        <>
          <DialogBody className="grid grid-cols-1 content-start gap-4">
            {!plan.official && (
              <Alert tone="warning">
                This app is not from the catalog. Install it only if you trust its publisher.
              </Alert>
            )}
            <InstallOptions plan={plan} choices={choices} change={change} />
            {inputs}
            <Disclosure label="Details">
              <TrustReview plan={plan} />
            </Disclosure>
            {last?.phase === "failed" && <Alert announce tone="danger">{last.message}</Alert>}
          </DialogBody>
          <DialogFooter>
            <Button
              variant="ghost"
              disabled={disabled}
              onClick={() => {
                send({ action: "decline", approval: plan.approval })
                close()
              }}
            >
              Don’t {verb.toLowerCase()}
            </Button>
            <Button type="submit" disabled={disabled}>{verb}</Button>
          </DialogFooter>
        </>
      )}
    </SettingsForm>
  )
}

function Outcome({ plan, requests, back }: { plan: Plan; requests: HostRequests; back: (() => void) | undefined }) {
  const { last } = requests
  const verb = verbOf(plan)

  if (last?.phase === "failed") {
    return (
      <>
        <Heading plan={plan} title={"Couldn’t " + verb.toLowerCase() + " " + plan.name}>
          {plan.update ? "The version you had still runs." : "Nothing was installed."}
        </Heading>
        <DialogBody>
          <Alert announce tone="danger">{last.message}</Alert>
        </DialogBody>
        <DialogFooter>
          <DialogClose size="md" variant={back ? "ghost" : "primary"}>Close</DialogClose>
          {back && <Button onClick={back}>Try again</Button>}
        </DialogFooter>
      </>
    )
  }
  if (last?.phase === "complete") {
    return (
      <>
        <Heading plan={plan} title={plan.name + (plan.update ? " is up to date" : " is ready")}>
          Version {plan.version}
        </Heading>
        <DialogFooter>
          <DialogClose size="md" variant="ghost">Done</DialogClose>
          <a className={buttonVariants()} href={plan.origin} target="_blank" rel="noopener noreferrer">
            Open {plan.name} <ArrowUpRightIcon />
          </a>
        </DialogFooter>
      </>
    )
  }

  return (
    <>
      <Heading plan={plan} title={(plan.update ? "Updating " : "Installing ") + plan.name}>
        This takes a minute or two. You can close this window.
      </Heading>
      <DialogBody className="pb-6">
        <InstallProgress name={plan.name} message={last?.message ?? ""} />
      </DialogBody>
    </>
  )
}

/**
 * The review dialog of `plan`. It stays open through the install, after the host has cleared the plan.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InstallReview({ plan, host, requests, close }: {
  plan: Plan
  host: typeof HostStatus.Type
  requests: HostRequests
  close: () => void
}) {
  const [approved, setApproved] = useState(false)
  const waiting = host.review?.slug === plan.slug && host.review.digest === plan.digest

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:w-[480px]">
        {approved
          ? (
            <Outcome
              plan={plan}
              requests={requests}
              back={waiting
                ? () => {
                  requests.forget()
                  setApproved(false)
                }
                : undefined}
            />
          )
          : (
            <>
              <Heading
                plan={plan}
                title={verbOf(plan) + " " + plan.name + (plan.update ? " " + plan.version : "") + "?"}
              >
                {plan.description}
              </Heading>
              <ReviewForm
                key={plan.digest}
                plan={plan}
                host={host}
                requests={requests}
                approve={() => setApproved(true)}
                close={close}
              />
            </>
          )}
      </DialogContent>
    </Dialog>
  )
}

/**
 * The line about a plan that waits for the owner's answer.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WaitingReview({ plan, open }: { plan: Plan; open: () => void }) {
  return (
    <Alert tone="info" action={<Button size="sm" variant="secondary" onClick={open}>Review</Button>}>
      {plan.name} {plan.version} is waiting for your answer.
    </Alert>
  )
}
