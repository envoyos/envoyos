/**
 * Signed tools from a publisher: add a release, review it, and turn it on or off.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Identifier } from "@envoyos/ui/identifier"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Textarea } from "@envoyos/ui/textarea"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult, type Atom } from "effect/reactivity"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureTag } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { proposeTools, publishTools, toolPackagesAtom } from "../atoms/tools.ts"
import { ToolReleaseForm } from "../model/toolReleaseForm.ts"

type Release = Atom.Success<typeof toolPackagesAtom>[number]

const states = { draft: "Needs your OK", active: "On", retired: "Off" } as const

function Review({ release, active }: { release: Release; active: Release | undefined }) {
  const { notify } = useScreen()
  const review = useWrite(publishTools(release.id))

  const draft = release.state === "draft"
  const submit = (action: "activate" | "retire") =>
    void review.submit({ action, digest: release.digest }).then((exit) => {
      if (Exit.isSuccess(exit)) {
        notify(action === "activate" ? "Tools turned on" : draft ? "Release rejected" : "Tools turned off")
      }
    })

  return (
    <article aria-label={release.slug + " version " + release.version} className="grid min-w-0 gap-2 px-4 py-3">
      <div className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-2">
        <span className="min-w-0 flex-1 font-medium wrap-anywhere">
          {release.slug} <span className="font-normal text-fg-muted">version {release.version}</span>
        </span>
        {!draft && <StatusValue name={states[release.state]} />}
        {release.state !== "retired" && (
          <Button size="sm" variant="secondary" disabled={review.pending} onClick={() => submit("retire")}>
            {draft ? "Reject" : "Turn off"}
          </Button>
        )}
        {draft && <Button size="sm" disabled={review.pending} onClick={() => submit("activate")}>Turn on</Button>}
      </div>
      <p className="text-xs text-fg-muted wrap-anywhere">
        {release.tools.length === 1 ? "1 tool" : release.tools.length + " tools"} on {release.host}
        {draft && active && ". Replaces version " + active.version}
      </p>
      {draft && (
        <p className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
          Check that this is the publisher you trust: <Identifier value={release.publisher} />
        </p>
      )}
      <Disclosure label="What it adds">
        <ul className="grid gap-2 text-xs">
          {release.tools.map((tool) => (
            <li key={tool.name} className="grid gap-1 wrap-anywhere">
              <span className="flex justify-between gap-3">
                <span>{tool.name}</span>
                <span className="text-fg-muted">{tool.risk === "read" ? "Reads" : "Changes"}</span>
              </span>
              <span className="text-fg-muted">
                {tool.operation}, from {tool.from}
                {tool.scopes.length > 0 && ", allowed: " + tool.scopes.join(", ")}
              </span>
              <code className="max-h-24 overflow-auto rounded-md bg-field p-2 text-fg-muted">{tool.schema}</code>
            </li>
          ))}
        </ul>
        {!draft && (
          <span className="flex items-center gap-2 text-xs text-fg-muted">
            Publisher <Identifier value={release.publisher} />
          </span>
        )}
      </Disclosure>
      {review.message() && <p role="alert" className="text-xs text-danger-fg">{review.message()}</p>}
    </article>
  )
}

/**
 * Every release, the ones that wait for the owner first, and a place to paste a new one.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToolReleases({ close }: { close: () => void }) {
  const { notify } = useScreen()
  const list = useAtomValue(toolPackagesAtom)
  const refresh = useAtomRefresh(toolPackagesAtom)
  const stage = useWrite(proposeTools)

  const rows = AsyncResult.isSuccess(list) ? list.value : []
  const form = useForm({
    defaultValues: { release: "" },
    validators: { onChange: Schema.toStandardSchemaV1(ToolReleaseForm) },
    onSubmit: ({ value }) =>
      stage.submit(Schema.decodeSync(ToolReleaseForm)(value).release).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify("Release ready to review")
        form.reset()
      })
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !stage.pending) close()
      }}
    >
      <DialogContent className="sm:w-[560px]">
        <DialogHeader>
          <DialogTitle>Signed tools</DialogTitle>
        </DialogHeader>
        <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
          {AsyncResult.isFailure(list) && (
            <div role="alert" className="flex items-center justify-between gap-2 text-fg-muted">
              Couldn’t load the releases.
              <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
            </div>
          )}
          {AsyncResult.isInitial(list) && (
            <div role="status">
              <span className="sr-only">Loading releases</span>
              <SkeletonBox width="100%" height={88} radius={12} />
            </div>
          )}
          {rows.length > 0 && (
            <div className="max-h-[24rem] divide-y divide-divider overflow-auto overscroll-contain rounded-xl border border-hairline">
              {rows.map((row) => (
                <Review
                  key={row.id}
                  release={row}
                  active={rows.find((item) => item.slug === row.slug && item.state === "active")}
                />
              ))}
            </div>
          )}
          <form
            noValidate
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              void form.handleSubmit()
            }}
          >
            <form.Field name="release">
              {(field) => (
                <Field invalid={!!fieldError(field.state.meta)}>
                  <FieldLabel>Add a release</FieldLabel>
                  <Textarea
                    className="min-h-20 font-mono text-xs"
                    autoResize={false}
                    spellCheck={false}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.currentTarget.value)}
                    placeholder="Paste what envoyos app sign-tools printed"
                  />
                  {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
                </Field>
              )}
            </form.Field>
            {stage.message() && (
              <p role="alert" className="text-danger-fg">
                {/* The server refuses a release it cannot verify or map as Invalid. */}
                {failureTag(stage.result) === "Invalid"
                  ? "This release couldn’t be verified. Ask the publisher for a new one."
                  : stage.message()}
              </p>
            )}
            <Button type="submit" className="justify-self-end" loading={stage.pending} disabled={stage.pending}>
              Add for review
            </Button>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
