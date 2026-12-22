/**
 * Review versioned tool-only applications before sharing their names with scoped clients.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Textarea } from "@envoyos/ui/textarea"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult, type Atom } from "effect/reactivity"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage, failureTag } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { proposeTools, publishTools, toolPackagesAtom } from "../atoms/tools.ts"
import { ToolReleaseForm } from "../model/toolReleaseForm.ts"

type Release = Atom.Success<typeof toolPackagesAtom>[number]

function Review({ release, active }: { release: Release; active: Release | undefined }) {
  const { notify } = useScreen()
  const review = useWrite(publishTools(release.id))

  const draft = release.state === "draft"
  const submit = (action: "activate" | "retire") =>
    void review.submit({ action, digest: release.digest }).then((exit) => {
      if (Exit.isSuccess(exit)) notify("Tool releases updated")
    })

  return (
    <article className="grid min-w-0 gap-3 border-t border-hairline pt-3">
      <div className="flex flex-wrap items-center gap-3">
        <strong>{release.slug} v{release.version}</strong>
        <span className="text-xs text-fg-muted">{humanize(release.state)} / {release.format} / {release.host}</span>
      </div>
      <p className="text-xs text-fg-muted wrap-anywhere">
        Publisher <code>{release.publisher}</code>
      </p>
      {draft && active && <p>Replaces v{active.version} on {active.host}</p>}
      <ol className="divide-y divide-hairline rounded-lg border border-hairline">
        {release.tools.map((tool) => (
          <li className="grid gap-1 px-3 py-2 wrap-anywhere" key={tool.name}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <code>tools.{release.slug}.v{release.version}.{tool.name}</code>
              <span className={tool.risk === "read" ? "text-fg-muted" : "text-warning-fg"}>
                {humanize(tool.risk)}
              </span>
            </div>
            <span className="text-xs text-fg-muted">{tool.from} → {tool.operation} on {tool.target}</span>
            <details className="text-xs text-fg-muted">
              <summary className="cursor-pointer">Permissions and schema</summary>
              <p>{tool.scopes.join(", ") || "Uses the current account grant"}</p>
              <code>{tool.schema}</code>
            </details>
          </li>
        ))}
      </ol>
      {draft && (
        <p className="text-xs text-fg-muted">
          Verify the publisher fingerprint before activating. Clients can only use operations they already have access
          to.
        </p>
      )}
      <div className="flex gap-2">
        {draft && <Button disabled={review.pending} onClick={() => submit("activate")}>Activate release</Button>}
        <Button variant="secondary" disabled={review.pending} onClick={() => submit("retire")}>
          {draft ? "Reject" : "Deactivate"}
        </Button>
      </div>
      {review.result._tag === "Failure" && (
        <p role="alert">
          {failureMessage(review.result) ??
            "Couldn’t update the release. Check the version and publisher, then verify your session."}
        </p>
      )}
    </article>
  )
}

// The API refuses a release it cannot verify or map as Invalid, which this names more precisely than the generic copy.
const importRefused = "Couldn’t import this release. Check its signature, host and operation names."

/**
 * Import a signed tool release for review, and activate or retire each release.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToolReleases() {
  const { notify } = useScreen()
  const list = useAtomValue(toolPackagesAtom)
  const stage = useWrite(proposeTools)

  const rows = AsyncResult.isSuccess(list) ? list.value : []
  const pending = rows.filter((row) => row.state === "draft").length
  const form = useForm({
    defaultValues: { release: "" },
    validators: { onChange: Schema.toStandardSchemaV1(ToolReleaseForm) },
    onSubmit: ({ value }) =>
      stage.submit(Schema.decodeSync(ToolReleaseForm)(value).release).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify("Release ready for review")
        form.reset()
      })
  })

  return (
    <details className="min-w-0 rounded-xl border border-hairline">
      <summary className="cursor-pointer px-4 py-3 font-medium">
        Tool releases{" "}
        <span className="ml-2 text-xs text-fg-muted">
          {list._tag === "Initial"
            ? "Loading releases…"
            : pending
            ? pending + " awaiting review"
            : "Import signed tools"}
        </span>
      </summary>
      <section className="grid min-w-0 gap-3 border-t border-hairline p-4">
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
                <FieldLabel>Signed release (JSON)</FieldLabel>
                <Textarea
                  className="max-h-44 font-mono text-xs"
                  autoResize={false}
                  spellCheck={false}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.currentTarget.value)}
                  placeholder="Paste the output of envoyos app sign-tools"
                />
                {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
              </Field>
            )}
          </form.Field>
          <Button
            type="submit"
            className="justify-self-start"
            variant="secondary"
            loading={stage.pending}
            disabled={stage.pending}
          >
            Import for review
          </Button>
        </form>
        {stage.result._tag === "Failure" && (
          <p role="alert">
            {failureTag(stage.result) === "Invalid"
              ? importRefused
              : failureMessage(stage.result) ?? importRefused}
          </p>
        )}
        {AsyncResult.isFailure(list) && <p role="alert">Couldn’t load releases. Refresh to try again.</p>}
        {list._tag === "Initial" && (
          <div role="status" className="grid gap-3">
            <span className="sr-only">Loading releases</span>
            {["42%", "36%"].map((width) => (
              <div key={width} className="grid gap-2 border-t border-hairline pt-3">
                <SkeletonBox width={width} height={14} />
                <SkeletonBox width="100%" height={72} radius={8} />
              </div>
            ))}
          </div>
        )}
        {rows.map((row) => (
          <Review
            key={row.id}
            release={row}
            active={rows.find((item) => item.slug === row.slug && item.state === "active")}
          />
        ))}
      </section>
    </details>
  )
}
