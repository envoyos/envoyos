import { type Installed, Invitation, Invite } from "@envoyos/api/Installations"
import { origins } from "@envoyos/react/Branding"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { NativeSelect } from "@envoyos/ui/native-select"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { GuestActions } from "../../access/components/GuestActions.tsx"

type Preset = typeof Invite.Type["role"]

/** @internal */
export function GuestInvite(
  { app, access }: { app: typeof Installed.Type; access: NonNullable<typeof Installed.Type.guestAccess> }
) {
  const { operator, href, view } = useScreen()
  const command = operator.command("inviteGuest")
  const { submit, result } = useMutation(command)
  const [visible, setVisible] = useState(false)
  const [label, setLabel] = useState("")
  const [role, setRole] = useState<Preset>("reader")
  const [workspace, setWorkspace] = useState("")
  const [days, setDays] = useState("7")
  const [review, setReview] = useState(false)
  const read = access.actions.filter((action) => /\.(read|list)$/.test(action))
  const [actions, setActions] = useState<ReadonlyArray<string>>(read)
  const testing = role === "tester"

  const payload = {
    revision: app.revision,
    label: label.trim(),
    role,
    workspace: testing ? "sandbox" : workspace.trim(),
    actions,
    days: Number(days)
  }
  const valid = !!days && Schema.is(Invite)(payload)
  const invitation = result._tag === "Success" && Schema.is(Invitation)(result.value) ? result.value : undefined

  if (!read.length) return <p className="text-sm text-fg-muted">Enable a guest read permission to invite people.</p>

  return (
    <Dialog
      open={visible}
      onOpenChange={(open) => {
        if (result.waiting) return
        setVisible(open)
        if (open) return
        if (invitation && operator.preview) operator.list({ ...view, page: "guests", id: "", before: "" }).invalidate()
        command.registry.set(command.atom, Atom.Reset)
        setLabel("")
        setDays("7")
        setRole("reader")
        setActions(read)
        setWorkspace("")
        setReview(false)
      }}
    >
      <DialogTrigger render={<Button size="sm" variant="secondary" />}>Invite guest</DialogTrigger>
      <DialogContent showClose={!result.waiting}>
        <DialogHeader>
          <DialogTitle>{invitation ? "Invitation link" : review ? "Review invitation" : "Invite a guest"}</DialogTitle>
          <DialogDescription>
            {invitation
              ? "Send this one-time link privately. Confirm the guest’s identity in Guests after they claim it."
              : "Grant access to one workspace in " + app.name + ". Only you can administer EnvoyOS."}
          </DialogDescription>
        </DialogHeader>
        {invitation ?
          (
            <DialogBody className="grid gap-3">
              <Input
                aria-label="Invitation link"
                className="font-mono"
                readOnly
                onFocus={(event) => event.target.select()}
                value={operator.preview
                  ? "preview-only"
                  : origins("app").account + "#claim=" + encodeURIComponent(invitation.invitation)}
              />
              <p className="text-xs text-fg-muted">
                {operator.preview
                  ? "Preview only. No one can redeem this link."
                  : "Redeem by " + new Date(invitation.redeemUntil).toLocaleString() + "."}
              </p>
              <a className="text-fg underline" href={href("guests")}>Manage guests</a>
            </DialogBody>
          ) :
          (
            <form
              className="min-h-0 flex flex-col"
              onSubmit={(event) => {
                event.preventDefault()
                if (!valid || result.waiting) return
                if (!review) return setReview(true)
                submit({ row: { ...payload, id: app.id }, value: "", key: crypto.randomUUID() })
              }}
            >
              <DialogBody className="grid gap-3 text-left">
                {review ?
                  (
                    <>
                      <p>
                        <strong className="wrap-anywhere">{payload.label}</strong> will have {role} access{" "}
                        {payload.days ? "for " + days + (days === "1" ? " day" : " days") : "until revoked"}.
                      </p>
                      <p className="wrap-anywhere">
                        {testing
                          ? "The test workspace contains sample records only."
                          : "They can read private records in the " + payload.workspace + " workspace."}
                      </p>
                      <p className="font-mono text-xs wrap-anywhere">{actions.join(", ")}</p>
                      <p>
                        Guests can’t spend AI credits, use connected accounts or send external messages. The link
                        expires in 24 hours. You’ll need to approve the guest before they can enter.
                      </p>
                      {result._tag === "Failure" && (
                        <p role="alert" className="text-danger">
                          Couldn’t create the invitation. Refresh the app permissions and verify your owner session.
                        </p>
                      )}
                    </>
                  ) :
                  (
                    <>
                      <label className="grid gap-2">
                        Guest name<Input
                          required
                          maxLength={100}
                          value={label}
                          onChange={(event) => setLabel(event.target.value)}
                        />
                      </label>
                      <label className="grid gap-2">
                        Access preset
                        <NativeSelect
                          value={role}
                          onChange={(event) => {
                            const next = Schema.decodeUnknownSync(Invite.fields.role)(event.target.value)
                            setRole(next)
                            setActions(next === "reader" ? read : access.actions)
                            if (next === "tester") setDays("7")
                          }}
                        >
                          <option value="reader">Reader</option>
                          <option value="contributor">Contributor</option>
                          {access.tester && <option value="tester">Tester</option>}
                        </NativeSelect>
                      </label>
                      {testing ?
                        <p>EnvoyOS creates a separate test workspace for this invitation.</p> :
                        (
                          <label className="grid gap-2">
                            Workspace ID
                            <Input
                              required
                              maxLength={48}
                              value={workspace}
                              onChange={(event) => setWorkspace(event.target.value)}
                              placeholder="family"
                            />
                            <span className="text-xs text-fg-muted">
                              Start with a lowercase letter. Use lowercase letters, digits and hyphens. The test- prefix
                              is reserved.
                            </span>
                          </label>
                        )}
                      <label className="grid gap-2">
                        Access duration in days<Input
                          type="number"
                          min={testing ? 1 : 0}
                          max={testing ? 30 : 365}
                          required
                          value={days}
                          onChange={(event) => setDays(event.target.value)}
                        />
                        <span className="text-xs text-fg-muted">
                          {testing ? "Test access lasts 1 to 30 days." : "Use 1 to 365 days, or 0 for ongoing access."}
                        </span>
                      </label>
                      <GuestActions
                        available={role === "reader" ? read : access.actions}
                        selected={actions}
                        update={setActions}
                      />
                    </>
                  )}
              </DialogBody>
              <DialogFooter>
                {review ?
                  (
                    <Button type="button" variant="ghost" disabled={result.waiting} onClick={() => setReview(false)}>
                      Back
                    </Button>
                  ) :
                  (
                    <DialogClose render={<Button type="button" disabled={result.waiting} variant="ghost" />}>
                      Cancel
                    </DialogClose>
                  )}
                <Button type="submit" loading={result.waiting} disabled={result.waiting || !valid}>
                  {review ? "Create invitation" : "Review invitation"}
                </Button>
              </DialogFooter>
            </form>
          )}
      </DialogContent>
    </Dialog>
  )
}
