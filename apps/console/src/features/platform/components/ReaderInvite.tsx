import { type Installed, Invitation, Invite } from "@envoyos/api/Installations"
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
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { useEffect, useState } from "react"
import { useScreen } from "../../../hooks/useScreen.ts"

/** @internal */
export function ReaderInvite({ app }: { app: typeof Installed.Type }) {
  const { operator, href, view } = useScreen()
  const command = operator.command("inviteReader")
  const { submit, result } = useMutation(command)
  const [visible, setVisible] = useState(false)
  const [label, setLabel] = useState("")
  const [days, setDays] = useState("7")
  const payload = { label: label.trim(), days: Number(days) }
  const invitation = result._tag === "Success" && Schema.is(Invitation)(result.value) ? result.value : undefined
  useEffect(() => {
    if (invitation && operator.preview) operator.list({ ...view, page: "guests", id: "", before: "" }).invalidate()
  }, [invitation, operator, view])
  return (
    <Dialog
      open={visible}
      onOpenChange={(open) => {
        if (result.waiting) return
        setVisible(open)
        if (open) return
        command.registry.set(command.atom, Atom.Reset)
        setLabel("")
        setDays("7")
      }}
    >
      <DialogTrigger render={<Button size="sm" variant="secondary" />}>Invite reader</DialogTrigger>
      <DialogContent showClose={!result.waiting}>
        <DialogHeader>
          <DialogTitle>{invitation ? "Invitation code" : "Invite a reader"}</DialogTitle>
          <DialogDescription>
            {invitation
              ? "Share this one-time code privately. Ask your guest to open Account, choose More options and accept the invitation."
              : "Allow read-only access to " + app.name +
                ". The guest must redeem the code within 24 hours. You’ll confirm their request in Guests."}
          </DialogDescription>
        </DialogHeader>
        {invitation ?
          (
            <DialogBody className="grid gap-3">
              <Input
                aria-label="Invitation code"
                className="font-mono"
                readOnly
                onFocus={(event) => event.target.select()}
                value={invitation.invitation}
              />
              <p className="text-xs text-fg-muted">
                {operator.preview
                  ? "Preview code only."
                  : "Redeem by " + new Date(invitation.redeemUntil).toLocaleString() + ". Access ends " +
                    new Date(invitation.expires).toLocaleString() + "."}
              </p>
              <a className="text-accent hover:underline" href={href("guests")}>Manage guests</a>
            </DialogBody>
          ) :
          (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                if (Schema.is(Invite)(payload)) {
                  submit({ row: { ...payload, id: app.id }, value: "", key: crypto.randomUUID() })
                }
              }}
            >
              <DialogBody className="grid gap-3 text-left">
                <label className="grid gap-2">
                  Guest name<Input
                    required
                    maxLength={100}
                    value={label}
                    onChange={(event) => setLabel(event.target.value)}
                  />
                </label>
                <label className="grid gap-2">
                  Access duration in days<Input
                    type="number"
                    min={1}
                    max={30}
                    required
                    value={days}
                    onChange={(event) => setDays(event.target.value)}
                  />
                </label>
                {result._tag === "Failure" && (
                  <p role="alert" className="text-danger">
                    Couldn’t create the invitation. Verify your owner session and try again.
                  </p>
                )}
              </DialogBody>
              <DialogFooter>
                <DialogClose render={<Button type="button" disabled={result.waiting} variant="ghost" />}>
                  Cancel
                </DialogClose>
                <Button type="submit" disabled={result.waiting || !Schema.is(Invite)(payload)}>
                  Create invitation
                </Button>
              </DialogFooter>
            </form>
          )}
      </DialogContent>
    </Dialog>
  )
}
