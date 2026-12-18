/**
 * Review versioned tool-only applications before sharing their names with scoped clients.
 * @stability unstable
 * @since 0.0.1
 */
import { useMutation } from "@envoyos/react/Requests"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Textarea } from "@envoyos/ui/textarea"
import { useState } from "react"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/records.ts"
import { toolPackages } from "../atoms/connections.ts"

/** @internal */
export function ToolReleases() {
  const { operator } = useScreen()
  const [value, set] = useState("")
  const list = useAtomValue(operator.toolPreview?.releases ?? toolPackages)
  const stage = useMutation(operator.command("proposeTools"))
  const review = useMutation(operator.command("publishTools"))
  const rows = list._tag === "Success" ? list.value : []
  const pending = rows.filter((row) => row.state === "draft").length
  useSavedChange(stage.result._tag === "Success" && !stage.result.waiting, "Release ready for review", () => set(""))
  useSavedChange(review.result._tag === "Success" && !review.result.waiting, "Tool releases updated")
  return (
    <details className="min-w-0 rounded-xl border border-hairline">
      <summary className="cursor-pointer px-4 py-3 font-medium">
        Tool releases{" "}
        <span className="ml-2 text-xs text-fg-muted">
          {pending ? pending + " awaiting review" : "Import signed tools"}
        </span>
      </summary>
      <section className="grid min-w-0 gap-3 border-t border-hairline p-4">
        {operator.preview && (
          <p className="text-xs text-fg-muted">
            Preview checks the signature locally. Activation only changes this tab.
          </p>
        )}
        <label className="grid gap-1.5">
          Signed release (JSON)
          <Textarea
            className="max-h-44 font-mono text-xs"
            autoResize={false}
            spellCheck={false}
            value={value}
            onChange={(e) => set(e.target.value)}
            placeholder="Paste the output of envoyos app sign-tools"
          />
        </label>
        <Button
          className="justify-self-start"
          variant="secondary"
          disabled={stage.result.waiting || !value.trim()}
          onClick={() => stage.submit({ key: crypto.randomUUID(), row: {}, value })}
        >
          Import for review
        </Button>
        {stage.result._tag === "Failure" && (
          <p role="alert">Couldn’t import this release. Check its signature, host and operation names.</p>
        )}
        {list._tag === "Failure" && <p role="alert">Couldn’t load releases. Refresh to try again.</p>}
        {rows.map((row) => {
          const draft = row.state === "draft"
          const active = rows.find((p) => p.slug === row.slug && p.state === "active")
          const submit = (action: string) =>
            review.submit({ key: crypto.randomUUID(), row: { action, id: row.id, digest: row.digest }, value: "" })
          return (
            <article className="grid min-w-0 gap-3 border-t border-hairline pt-3" key={row.id}>
              <div className="flex flex-wrap items-center gap-3">
                <strong>{row.slug} v{row.version}</strong>
                <span className="text-xs text-fg-muted">{humanize(row.state)} / {row.format} / {row.host}</span>
              </div>
              <p className="text-xs text-fg-muted wrap-anywhere">
                Publisher <code>{row.publisher}</code>
              </p>
              {draft && active && <p>Replaces v{active.version} on {active.host}</p>}
              <ol className="divide-y divide-hairline rounded-lg border border-hairline">
                {row.tools.map((tool) => (
                  <li className="grid gap-1 px-3 py-2 wrap-anywhere" key={tool.name}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <code>tools.{row.slug}.v{row.version}.{tool.name}</code>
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
                  Verify the publisher fingerprint before activating. Clients can only use operations they already have
                  access to.
                </p>
              )}
              <div className="flex gap-2">
                {draft && (
                  <Button disabled={review.result.waiting} onClick={() => submit("activate")}>Activate release</Button>
                )}
                <Button variant="secondary" disabled={review.result.waiting} onClick={() => submit("retire")}>
                  {draft ? "Reject" : "Deactivate"}
                </Button>
              </div>
            </article>
          )
        })}
        {review.result._tag === "Failure" && (
          <p role="alert">Couldn’t update the release. Check the version and publisher, then verify your session.</p>
        )}
      </section>
    </details>
  )
}
