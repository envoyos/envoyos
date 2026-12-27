/**
 * The panel's Access section: invite, claim and revoke guests, create and revoke shares, revoke sessions and devices,
 * and rotate credentials. Every control dispatches an action from `actions/access.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Group, RecordPicker } from "@envoyos/preview/PanelControls"
import { useAtomValue } from "@envoyos/react/Runtime"

import {
  claimInvitation,
  createShare,
  inviteGuest,
  revokeDevice,
  revokeGuest,
  revokeSession,
  revokeShare,
  rotateCredential
} from "../actions/access.ts"
import type { World } from "../world/World.ts"
import { ButtonRow } from "./ButtonRow.tsx"
import { usePicked } from "./usePicked.ts"

const shown = 30

function Guests({ world }: { readonly world: World }) {
  const guests = world.access.guests.filter((guest) => !guest.revoked).slice(0, shown)
  const [guest, pick] = usePicked(guests, (each) => each.id)

  return (
    <Group title="Guests" hint="A claimed invitation waits on the Guests page for your approval.">
      <ButtonRow>
        <Act entry={inviteGuest("Riley Chen")}>Invite a guest</Act>
      </ButtonRow>
      <RecordPicker
        label="Guest"
        records={guests}
        id={(each) => each.id}
        describe={(each) => each.name + (each.guest === null ? ": unclaimed" : each.confirmed ? "" : ": waiting")}
        value={guest?.id}
        onChange={pick}
      />
      {guest && (
        <ButtonRow>
          {guest.guest === null && <Act entry={claimInvitation(guest.id)}>Claim it</Act>}
          <Act entry={revokeGuest(guest.id)} tone="danger">Revoke</Act>
        </ButtonRow>
      )}
    </Group>
  )
}

function Shares({ world }: { readonly world: World }) {
  const shares = world.access.shares.filter((share) => share.revoked === null).slice(0, shown)
  const [share, pick] = usePicked(shares, (each) => each.id)

  return (
    <Group title="Shares">
      <ButtonRow>
        <Act entry={createShare()}>Create a share</Act>
      </ButtonRow>
      <RecordPicker
        label="Share"
        records={shares}
        id={(each) => each.id}
        describe={(each) => each.name + ": " + each.status}
        value={share?.id}
        onChange={pick}
      />
      {share && <Act entry={revokeShare(share.id)} tone="danger">Revoke it</Act>}
    </Group>
  )
}

function Sessions({ world }: { readonly world: World }) {
  const { sessions } = world.access
  const devices = world.access.devices.filter((device) => !device.revoked).slice(0, shown)
  const [session, pickSession] = usePicked(sessions, (each) => each.id)
  const [device, pickDevice] = usePicked(devices, (each) => each.id)

  return (
    <Group title="Sessions and devices">
      <RecordPicker
        label="Session"
        records={sessions}
        id={(each) => each.id}
        describe={(each) => (each.browser ?? "Unknown browser") + (each.current ? ", this device" : "")}
        value={session?.id}
        onChange={pickSession}
      />
      {session && <Act entry={revokeSession(session.id)} tone="danger">Sign it out</Act>}
      <RecordPicker
        label="Device"
        records={devices}
        id={(each) => each.id}
        describe={(each) => each.name}
        value={device?.id}
        onChange={pickDevice}
      />
      {device && <Act entry={revokeDevice(device.id)} tone="danger">Revoke the device</Act>}
    </Group>
  )
}

function Credentials({ world }: { readonly world: World }) {
  const { credentials } = world.access
  const [credential, pick] = usePicked(credentials, (each) => each.id)

  return (
    <Group title="Credentials" hint="A rotation shows the new version and lifts a suspension.">
      <RecordPicker
        label="Credential"
        records={credentials}
        id={(each) => each.id}
        describe={(each) => each.service + " version " + each.version}
        value={credential?.id}
        onChange={pick}
      />
      {credential && <Act entry={rotateCredential(credential.id)}>Rotate it</Act>}
    </Group>
  )
}

/**
 * The Access section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccessSection() {
  const world = worldOf<World>(useAtomValue(stateAtom))

  return (
    <>
      <Guests world={world} />
      <Shares world={world} />
      <Sessions world={world} />
      <Credentials world={world} />
    </>
  )
}
