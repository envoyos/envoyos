/**
 * Who and what each scenario has, by stable id: the owner's files, documents and texts, and the links a recipient
 * may open. The world reads the same cast, so a link, its file and what the owner received always agree.
 * @stability unstable
 * @since 0.0.1
 */
import type { ShareAction } from "@envoyos/protocol/Sharing"

import type { Scenario } from "./scenarios.ts"

export { type Scenario, scenarios } from "./scenarios.ts"

/**
 * What a link opens. `note` is a text upload link: the recipient writes to the owner and reads nothing.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Kind = "file" | "collection" | "document" | "text" | "drop" | "note"

/**
 * One share link. `target` is the id of the file, collection, document or text it opens, or the drop's id.
 * `expiresIn` is how long after the tab's `now` it expires; without it the link lasts a week.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LinkCast {
  readonly id: string
  readonly label: string
  readonly kind: Kind
  readonly target: string
  readonly actions: ReadonlyArray<typeof ShareAction.Type>
  readonly live?: boolean
  readonly passphrase?: string
  readonly expiresIn?: number
  readonly status?: "active" | "expired" | "revoked"
}

/**
 * One scenario's cast. `opens` is the link the tab opens until the reviewer picks another.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Cast {
  readonly opens: string
  readonly files: ReadonlyArray<{
    readonly id: string
    readonly name: string
    readonly mediaType: string
    readonly content: string
    readonly collectionId?: string
  }>
  readonly documents: ReadonlyArray<{ readonly id: string; readonly title: string; readonly content: string }>
  readonly texts: ReadonlyArray<{ readonly id: string; readonly content: string }>
  readonly links: ReadonlyArray<LinkCast>
}

/**
 * A stable UUID for preview record `n`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const uuid = (n: number) => "00000000-0000-4000-8000-" + n.toString(16).padStart(12, "0")

const notes = `Release checklist

Review the release checklist before Friday.

1. Check the onboarding flow on mobile.
2. Confirm the support links in the welcome email.
3. Send the final release notes to the team.`

const kit = uuid(30)
const empty = uuid(31)

const fileLinks: Cast = {
  opens: "notes",
  files: [
    { id: uuid(1), name: "Project notes.txt", mediaType: "text/plain", content: notes },
    {
      id: uuid(2),
      name: "Budget.csv",
      mediaType: "text/csv",
      content: "item,amount\nVenue,1200\nCatering,640\nPrinting,95\n"
    },
    {
      id: uuid(3),
      name: "Agenda.txt",
      mediaType: "text/plain",
      content: "Review the release checklist.",
      collectionId: kit
    },
    {
      id: uuid(4),
      name: "Contacts.txt",
      mediaType: "text/plain",
      content: "Contact the project owner for an invitation.",
      collectionId: kit
    },
    { id: uuid(5), name: "Release notes.txt", mediaType: "text/plain", content: notes, collectionId: kit }
  ],
  documents: [],
  texts: [{ id: uuid(40), content: "Meet at the north entrance at 10." }],
  links: [
    {
      id: "notes",
      label: "Project notes",
      kind: "file",
      target: uuid(1),
      actions: ["preview", "download"],
      live: true
    },
    {
      id: "budget",
      label: "Budget, with a passphrase",
      kind: "file",
      target: uuid(2),
      actions: ["download"],
      passphrase: "north-harbor"
    },
    { id: "kit", label: "Release kit collection", kind: "collection", target: kit, actions: ["preview", "download"] },
    { id: "empty", label: "Empty collection", kind: "collection", target: empty, actions: ["preview"] },
    { id: "meet", label: "Meeting point text", kind: "text", target: uuid(40), actions: ["preview", "download"] }
  ]
}

const itinerary = `Meet at the station at 10. We’ll take the train to the coast.

Bring a light jacket for the walk back along the beach.`

const documentReview: Cast = {
  opens: "itinerary",
  files: [],
  documents: [
    { id: uuid(50), title: "Trip itinerary", content: itinerary },
    { id: uuid(51), title: "Board minutes", content: "The board approved the spring budget.\n\nNext meeting: May 4." }
  ],
  texts: [],
  links: [
    {
      id: "itinerary",
      label: "Trip itinerary, live",
      kind: "document",
      target: uuid(50),
      actions: ["preview", "comment", "download"],
      live: true
    },
    {
      id: "minutes",
      label: "Board minutes, fixed, with a passphrase",
      kind: "document",
      target: uuid(51),
      actions: ["preview", "download"],
      passphrase: "board-minutes"
    }
  ]
}

const uploadDrop: Cast = {
  opens: "inbox",
  files: [],
  documents: [],
  texts: [],
  links: [
    { id: "inbox", label: "Send files to Alex", kind: "drop", target: uuid(60), actions: ["upload"] },
    { id: "note", label: "Send Alex a note", kind: "note", target: uuid(61), actions: ["upload"] }
  ]
}

const ended: Cast = {
  opens: "boarding",
  files: [
    {
      id: uuid(6),
      name: "Boarding pass.txt",
      mediaType: "text/plain",
      content: "Gate 14, seat 22A. Boarding at 9:40."
    },
    { id: uuid(7), name: "Old invoice.txt", mediaType: "text/plain", content: "Invoice 1042, paid." }
  ],
  documents: [
    { id: uuid(52), title: "Draft contract", content: "This draft is no longer shared." },
    { id: uuid(53), title: "Shared plan", content: "Week one: planning. Week two: build." }
  ],
  texts: [],
  links: [
    {
      id: "boarding",
      label: "Boarding pass, ends a minute after opening",
      kind: "file",
      target: uuid(6),
      actions: ["preview", "download"],
      expiresIn: 60_000
    },
    {
      id: "invoice",
      label: "Old invoice, expired",
      kind: "file",
      target: uuid(7),
      actions: ["preview"],
      status: "expired"
    },
    {
      id: "contract",
      label: "Draft contract, revoked",
      kind: "document",
      target: uuid(52),
      actions: ["preview"],
      status: "revoked"
    },
    {
      id: "plan",
      label: "Shared plan, still open",
      kind: "document",
      target: uuid(53),
      actions: ["preview", "comment"],
      live: true
    }
  ]
}

const casts: Record<Scenario, Cast> = { file: fileLinks, document: documentReview, drop: uploadDrop, expired: ended }

/**
 * The cast of `scenario`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const castOf = (scenario: Scenario): Cast => casts[scenario]
