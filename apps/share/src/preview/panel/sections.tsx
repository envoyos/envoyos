/**
 * Share's panel: which link the recipient opens, what the owner does to it, how uploads behave and what the owner
 * received, beside the kit's scenario and network sections. Every change goes through the store, so the page sees it
 * through the served API.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { Pages } from "@envoyos/preview/Pages"
import type { Section } from "@envoyos/preview/Panel"
import { configureAtom, previewAtom, settingsAtom, stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Choice, Group, RecordPicker } from "@envoyos/preview/PanelControls"
import { NetworkSection, ScenarioSection } from "@envoyos/preview/PanelSections"
import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"
import { useState } from "react"

import { expire, failPreview, refuseUploads, revoke, updateDocument } from "../actions/share.ts"
import type { World } from "../world/share.ts"
import { pages } from "./pages.ts"

// The fragment is the page's own input, so opening another link saves the pick and loads the page again.
const openAtom = Atom.fn((fragment: string, get) =>
  get(previewAtom)!.store.configure((settings) => ({
    ...settings,
    toggles: { ...settings.toggles, link: fragment || "none" }
  })).pipe(Effect.andThen(Effect.sync(() => location.reload())))
)

function LinksPages() {
  const open = useAtomSet(openAtom)

  return <Pages pages={pages} navigate={(path) => open(path.slice(2))} />
}

const previewed = new Set(["file", "collection", "document", "text"])

/**
 * Put the picked link into any state the owner can cause.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function LinksSection() {
  const world = worldOf<World>(useAtomValue(stateAtom))
  const [chosen, pick] = useState<string>()
  const link = world.links.find((candidate) => candidate.id === chosen) ?? world.links[0]

  return (
    <>
      <Group title="Link" hint="Open the link first. Changes reach the open page at its next access check, at once.">
        <RecordPicker
          label="Link"
          records={world.links}
          id={(record) => record.id}
          describe={(record) => record.label + (record.status === "active" ? "" : ", " + record.status)}
          value={link?.id}
          onChange={pick}
        />
      </Group>
      {link && link.status === "active" && (
        <Group title="Access" hint="The open page shows Link unavailable.">
          <div className="flex flex-wrap gap-2">
            <Act entry={expire(link.id)} tone="danger">Expire the link</Act>
            <Act entry={revoke(link.id)} tone="danger">Revoke the link</Act>
          </div>
        </Group>
      )}
      {link && previewed.has(link.kind) && (
        <Group title="Preview" hint="A failing preview shows Retry preview. Downloads still work.">
          {link.previewFails
            ? <Act entry={failPreview(link.id, false)}>Let the preview load</Act>
            : <Act entry={failPreview(link.id, true)} tone="danger">Fail the preview</Act>}
        </Group>
      )}
      {link?.kind === "document" && (
        <Group
          title="Document"
          hint={"A live link shows The owner updated the document. " +
            (world.documents.find((document) => document.id === link.target)?.revisions.length ?? 1) +
            " revisions so far."}
        >
          <Act entry={updateDocument(link.target)}>Update the document</Act>
        </Group>
      )}
      {link?.kind === "drop" && (
        <Group title="Scanner" hint="A refused file shows the scan limit notice when the upload completes.">
          {link.refusesUploads
            ? <Act entry={refuseUploads(link.id, false)}>Accept files again</Act>
            : <Act entry={refuseUploads(link.id, true)} tone="danger">Refuse every file</Act>}
        </Group>
      )}
    </>
  )
}

const speeds = [{ value: "normal", label: "Normal" }, { value: "slow", label: "Slow" }] as const

/**
 * How fast uploads go, and what the owner received.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UploadsSection() {
  const world = worldOf<World>(useAtomValue(stateAtom))
  const settings = useAtomValue(settingsAtom)
  const configure = useAtomSet(configureAtom)
  const speed = settings.toggles.uploadSpeed === "slow" ? "slow" : "normal"

  return (
    <>
      <Group title="Upload speed" hint="Each file goes in eight parts. Slow takes 3 seconds a part, to pause between.">
        <Choice
          label="Upload speed"
          value={speed}
          options={speeds}
          onChange={(uploadSpeed) => configure({ toggles: { ...settings.toggles, uploadSpeed } })}
        />
      </Group>
      <Group title="Uploads">
        {world.uploads.length === 0
          ? <p className="text-xs text-fg-muted">No upload yet.</p>
          : world.uploads.map((upload) => (
            <p key={upload.id} className="text-xs text-fg-muted">
              {upload.name}: {upload.state}, {upload.received.length} of{" "}
              {Math.max(1, Math.ceil(upload.bytes / upload.partSize))} parts
            </p>
          ))}
      </Group>
      <Group title="Received by the owner">
        {world.sent.length === 0
          ? <p className="text-xs text-fg-muted">Nothing yet.</p>
          : world.sent.map((sent) => (
            <p key={sent.id} className="text-xs text-fg-muted wrap-anywhere">
              {sent.kind === "comment" ? "Comment" : sent.kind === "text" ? "Text" : "File"}: {sent.content}
            </p>
          ))}
      </Group>
    </>
  )
}

const states: ReadonlyArray<readonly [string, string]> = [
  ["No link", "Go to, No link."],
  ["Passphrase", "Open any link."],
  ["Wrong passphrase", "Open a passphrase link with another passphrase, or an expired link."],
  ["Opening", "Network, Opening and access checks: Slow, then Open."],
  ["Couldn't open", "Network, Opening and access checks: Error, then Open."],
  ["File, collection, document, text", "File links and Document review."],
  ["Retry preview", "Links, Fail the preview, then open the link."],
  ["Owner updated", "Document review, open it, then Update the document."],
  ["Comment sent", "Document review, send a comment."],
  ["Link unavailable", "Expire or revoke an open link, or wait a minute on the boarding pass."],
  ["Access check failed", "Open a link, then Network, Opening and access checks: Error."],
  ["Uploading, paused, sent", "Upload drop, send a file, pause it and send it again."]
]

function StatesSection() {
  return (
    <Group title="Every screen" hint="Where each recipient screen comes from.">
      <dl className="grid gap-1.5 text-xs">
        {states.map(([state, how]) => (
          <div key={state}>
            <dt className="font-medium text-fg">{state}</dt>
            <dd className="text-fg-muted">{how}</dd>
          </div>
        ))}
      </dl>
    </Group>
  )
}

/**
 * The panel's sections, in review order.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const sections: ReadonlyArray<Section> = [
  { id: "scenario", label: "Scenario", Component: ScenarioSection },
  { id: "pages", label: "Go to", Component: LinksPages },
  { id: "links", label: "Links", Component: LinksSection },
  { id: "uploads", label: "Uploads", Component: UploadsSection },
  { id: "network", label: "Network", Component: NetworkSection },
  { id: "states", label: "Screens", Component: StatesSection }
]
