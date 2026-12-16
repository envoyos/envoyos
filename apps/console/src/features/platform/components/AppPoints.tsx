/**
 * Confirm the scope and interruption before touching a managed database.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent, Managed, Request } from "@envoyos/protocol/Agent"
import type { Point } from "@envoyos/protocol/AppPoints"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { useState } from "react"

type Props = { host: typeof Agent.Type; disabled: boolean; send: (request: typeof Request.Type) => void }
type Selection = { app: typeof Managed.Type; point?: typeof Point.Type }

const reasons = { manual: "Manual", update: "Before update", safety: "Before restore" }

function describe(point: typeof Point.Type) {
  return reasons[point.reason] + " · " + new Date(point.at).toLocaleString() + " · " + point.version + " · " +
    (point.bytes / 1048576).toFixed(1) + " MiB"
}

/** @internal */
export function AppPoints({ host, send, disabled }: Props) {
  const [selection, choose] = useState<Selection>()
  const active = host.managed.filter((app) => app.status === "active")
  if (!active.length || !host.points) return null

  return (
    <details className="border-t pt-3">
      <summary>Application recovery points</summary>
      <p className="my-2 text-xs text-fg-muted">
        This server keeps two manual points, two pre-update points and a safety copy per app. Back up external files
        separately.
      </p>
      {active.map((app) => (
        <section key={app.id} className="grid gap-2 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{app.slug}</strong>
            <Button size="sm" disabled={disabled} variant="secondary" onClick={() => choose({ app })}>
              Create point
            </Button>
          </div>
          {host.points?.filter((point) => point.id === app.id).map((point) => (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs" key={point.point}>
              <span>{describe(point)}</span>
              <Button size="sm" variant="ghost" disabled={disabled} onClick={() => choose({ app, point })}>
                Restore
              </Button>
            </div>
          ))}
        </section>
      ))}
      <Dialog
        open={!!selection}
        onOpenChange={(open) => {
          if (!open) choose(undefined)
        }}
      >
        {selection && (
          <DialogContent>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                const { app: { slug, id, revision }, point } = selection
                if (point) {
                  if (new FormData(event.currentTarget).get("confirm") !== slug) return
                  send({ action: "restore", slug, id, revision, point: point.point, confirm: slug })
                } else send({ action: "snapshot", slug, id, revision })
                choose(undefined)
              }}
            >
              <DialogHeader>
                <DialogTitle>
                  {selection.point ? "Restore" : "Create recovery point for"} {selection.app.slug}
                </DialogTitle>
              </DialogHeader>
              <DialogBody>
                <div className="grid gap-3 text-sm">
                  <p>This pauses only {selection.app.slug} while PostgreSQL copies and checks its database.</p>
                  {selection.point && (
                    <>
                      <strong>{describe(selection.point)}</strong>
                      <p>
                        After taking a safety copy, EnvoyOS replaces this app’s database and settings. Later changes
                        will disappear. The current image and permissions stay in place. External files stay unchanged.
                      </p>
                      <label>
                        Type {selection.app.slug}{" "}
                        to restore<Input name="confirm" required pattern={selection.app.slug} autoComplete="off" />
                      </label>
                    </>
                  )}
                </div>
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => choose(undefined)}>Cancel</Button>
                <Button type="submit" disabled={disabled}>
                  {selection.point ? "Restore application" : "Create point"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </details>
  )
}
