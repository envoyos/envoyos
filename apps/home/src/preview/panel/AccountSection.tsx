/**
 * The Account section: which screen `/auth` opens, the made-up secrets to type into it, and requests that arrive
 * from outside, such as a device asking to pair.
 * @stability unstable
 * @since 0.0.1
 */
import { stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Choice, type ChoiceOption, Group, RecordPicker, Row } from "@envoyos/preview/PanelControls"
import { PasskeySection } from "@envoyos/preview/PanelSections"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useState } from "react"

import { approveGuest, enter, type Flow, invite, requestPairing } from "../actions/account.ts"
import type { World } from "../world/World.ts"

const flows: ReadonlyArray<ChoiceOption<Flow>> = [
  { value: "signIn", label: "Sign in" },
  { value: "recover", label: "Recover access" },
  { value: "invite", label: "Join a workspace" },
  { value: "passkeys", label: "Manage owner access" },
  { value: "pairing", label: "Pair a device" },
  { value: "claim", label: "Invitation link" },
  { value: "invitation", label: "Mailed invitation" },
  { value: "setupBrowser", label: "Set up in this browser" },
  { value: "setupProtected", label: "Set up with an enrollment secret" },
  { value: "restore", label: "Restore on the recovery server" },
  { value: "setupClosed", label: "Setup window closed" }
]

function Secret({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <Row label={label}>
      <code className="block break-all rounded-md bg-field px-2 py-1 text-xs select-all">{value}</code>
    </Row>
  )
}

/**
 * The Account section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccountSection() {
  const { account } = worldOf<World>(useAtomValue(stateAtom))
  const [flow, setFlow] = useState<Flow>("signIn")
  const open = account.invitations.find((invitation) => invitation.claimedBy === null)
  const pairing = account.pairings.find((candidate) => !candidate.approved)
  const waiting = account.guests.filter((guest) => !guest.approved)
  const [guest, pickGuest] = useState<string>()

  return (
    <>
      <Group title="Screen" hint="Opens /auth on this screen. Setup screens put the workspace back into setup.">
        <Choice label="Screen" value={flow} options={flows} onChange={setFlow} />
        <div className="flex flex-wrap gap-2">
          <Act entry={enter(flow)}>Use this screen</Act>
          <Button size="sm" variant="ghost" onClick={() => location.assign("/auth")}>Go to sign-in</Button>
        </div>
      </Group>
      <Group title="Sign-in details" hint="Made up for this preview. Type them into the real forms.">
        {account.owner ?
          (
            <>
              <Secret label="Username" value={account.owner.username} />
              <Secret label="Password" value={account.owner.password} />
            </>
          ) :
          <p className="text-xs text-fg-muted">No owner yet. Set up the workspace first.</p>}
        <Secret label="Enrollment secret" value={account.secret} />
        {account.codes[0] && (
          <Secret label={"Recovery code, " + account.codes.length + " left"} value={account.codes[0]} />
        )}
      </Group>
      <Group title="Invitations" hint="A mailed invitation asks for the emailed code first.">
        {open ?
          (
            <>
              <Secret label="Invitation code" value={open.code} />
              <Secret label="Emailed code" value={open.email} />
            </>
          ) :
          <p className="text-xs text-fg-muted">Every invitation is taken.</p>}
        <Act entry={invite()}>Send another invitation</Act>
        {waiting.length > 0 && (
          <>
            <RecordPicker
              label="Guest waiting for approval"
              records={waiting}
              id={(candidate) => candidate.id}
              describe={(candidate) => candidate.name + " (" + candidate.id.slice(-4) + ")"}
              value={guest}
              onChange={pickGuest}
            />
            <Act entry={approveGuest(guest ?? waiting[0]!.id)}>Approve guest</Act>
          </>
        )}
      </Group>
      <Group title="Pairing" hint="Verify as the owner on Pair a device, then review the request with its code.">
        {pairing ?
          <Secret label="Pairing code" value={pairing.code} /> :
          <p className="text-xs text-fg-muted">No device is waiting.</p>}
        <Act entry={requestPairing()}>A device asks to pair</Act>
      </Group>
      <PasskeySection />
    </>
  )
}
