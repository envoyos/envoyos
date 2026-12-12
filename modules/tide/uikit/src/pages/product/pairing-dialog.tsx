import { useCallback, useState } from "react"

import type { PairingCode as Code } from "@envoyos/tide-domain/devices/Pairing"
import { Button } from "@envoyos/tide-ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/tide-ui/dialog"
import { Field, FieldLabel } from "@envoyos/tide-ui/field"
import { Input } from "@envoyos/tide-ui/input"
import { ExtensionScopes, PairingCode } from "@envoyos/tide-ui/tide/devices/pairing"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Pairing dialog",
  group: "Settings",
  order: 2,
  lead:
    "Pairs the extension from Settings → Devices: a name and the extension's three scopes, then a one-time code with its countdown.",
  uses: ["@ui-sdk/react/dialog", "usehooks-ts"]
}

type State = "name" | "code" | "runOut"

const OPTIONS = [["name", "Choosing the name"], ["code", "Showing the code"], ["runOut", "Run out"]] as const
const MINUTE = 60_000
// Example codes: a renewed one differs, so the change shows.
const CODES: ReadonlyArray<Code> = ["K7QF2MXP" as Code, "W4HT9NRC" as Code]
const ADDRESS = "https://tide.example.com"

// An example's expiry, made when it is picked so the code counts down from then; run out is a second ago.
const expiryOf = (state: State) => new Date(Date.now() + (state === "runOut" ? -1000 : 10 * MINUTE))

// What the dialog's body holds in each state; the kit shows it in place, and in the dialog's frame on request.
function Content({ state, code, expiresAt, onRenew }: {
  readonly state: State
  readonly code: Code
  readonly expiresAt: Date
  readonly onRenew: () => void
}) {
  if (state !== "name") return <PairingCode code={code} expiresAt={expiresAt} address={ADDRESS} onRenew={onRenew} />
  return (
    <div className="flex flex-col gap-5">
      <Field>
        <FieldLabel>Name</FieldLabel>
        <Input defaultValue="Chrome on macOS" placeholder="Chrome on the laptop" />
      </Field>
      <div className="grid gap-2">
        <p aria-hidden="true" className="text-sm leading-5 font-medium text-fg-muted">It may</p>
        <ExtensionScopes />
      </div>
    </div>
  )
}

function States() {
  const [picked, setPicked] = useState(() => ({ state: "name" as State, expiresAt: expiryOf("name"), renewals: 0 }))
  const [open, setOpen] = useState(false)
  const pick = useCallback((state: State) => setPicked({ state, expiresAt: expiryOf(state), renewals: 0 }), [])
  // A new code works 10 minutes from now, as the web's dialog asks the API for.
  const renew = useCallback(
    () => setPicked((current) => ({ state: "code", expiresAt: expiryOf("code"), renewals: current.renewals + 1 })),
    []
  )
  const show = useCallback(() => setOpen(true), [])
  const hide = useCallback(() => setOpen(false), [])
  const content = (
    <Content
      state={picked.state}
      code={CODES[picked.renewals % CODES.length]!}
      expiresAt={picked.expiresAt}
      onRenew={renew}
    />
  )
  const naming = picked.state === "name"

  return (
    <div className="flex w-full max-w-[480px] flex-col gap-4">
      <DemoBar>
        <ChoiceBar label="Example state" options={OPTIONS} value={picked.state} onChange={pick} />
      </DemoBar>
      <div className="rounded-[20px] bg-bg p-6 shadow-card dark:bg-bg-2">{content}</div>
      <Button variant="secondary" className="self-center" onClick={show}>Open as a dialog</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:w-[480px]">
          <DialogHeader>
            <DialogTitle>{naming ? "Pair the extension" : "Pair Chrome on macOS"}</DialogTitle>
            <DialogDescription>
              {naming ?
                "Get a one-time code, then enter it in the extension's popup to connect it to tide." :
                "It shows under Devices once the extension uses the code."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>{content}</DialogBody>
          <DialogFooter>
            {naming ? <Button variant="secondary" onClick={hide}>Cancel</Button> : null}
            <Button onClick={hide}>{naming ? "Get a code" : "Done"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function PairingDialogPage() {
  return (
    <Section
      title="States"
      lead="Choosing the name, showing the code (counting down each second), and run out, with a new code a press away."
    >
      <Preview stage="beige" height="lg">
        <States />
      </Preview>
      <Note>
        The name starts as the browser's ("Chrome on macOS"); the scopes are fixed, so they are chips, not checkboxes.
        The code is eight characters without 0, 1, O or I, shown as two groups of four, and works once for 10 minutes.
        Once it runs out it is struck through and the steps dim; Get a new code asks for another with the same name.
        Closing the dialog forgets the code. "New device" stays for agents over MCP.
      </Note>
    </Section>
  )
}
