/**
 * What Linked Alpha offers other apps: its note record and the operations that create, read and capture notes. Linked
 * Beta builds its typed client from the same declarations, so the two fixtures cannot drift.
 * @stability unstable
 * @since 0.0.1
 */
import { make } from "@envoyos/sdk/Operations"
import { Schema } from "effect"

/**
 * Linked Alpha's manifest id.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const alpha = "linked-alpha"

/**
 * A note as other apps see it. `revision` starts at 1 and grows with each rename.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Note = Schema.Struct({ id: Schema.String, title: Schema.String, revision: Schema.Int })

/**
 * A decoded note.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Note = typeof Note.Type

/**
 * A note title: one line of 1 to 200 characters.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Title = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200))

/**
 * How long `create_note` waits before it creates the note, in milliseconds, at most 20 seconds. A test holds a call
 * with it, so the owner can revoke the link while the provider's run is still going.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Hold = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 20000 }))

/**
 * The input of `create_note` v1.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CreateInput = Schema.Struct({ title: Title, hold: Schema.optionalKey(Hold) })

/**
 * The input of `get_note` v1.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const GetInput = Schema.Struct({ id: Schema.String })

/**
 * The input of `capture_note` v1: the parts of an intent delivery it reads. The handler accepts text only, so Core
 * never sends a file. The job contract cannot carry the delivery's id patterns, so the fields stay plain strings.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CaptureInput = Schema.Struct({
  intent: Schema.String,
  action: Schema.Literals(["share", "capture"]),
  source: Schema.String,
  reference: Schema.optionalKey(Schema.String),
  text: Schema.optionalKey(Schema.String)
})

const job = (name: string) => ({
  name,
  version: 1,
  timeout: 30000,
  attempts: 3,
  concurrency: 2,
  capabilities: ["events.publish"]
})

/**
 * `create_note` v1: create a note with a title, for other apps.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const createNote = make({
  name: "create_note",
  version: 1,
  title: "Create a note",
  description: "Create a note in Linked Alpha with a title.",
  risk: "write",
  audiences: ["apps"],
  resource: "note",
  input: CreateInput,
  output: Note,
  job: job("note.create")
})

/**
 * `get_note` v1: read one note by its id, for other apps.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const getNote = make({
  name: "get_note",
  version: 1,
  title: "Read a note",
  description: "Read one Linked Alpha note by its id.",
  risk: "read",
  audiences: ["apps"],
  resource: "note",
  input: GetInput,
  output: Note,
  job: { ...job("note.get"), capabilities: [] }
})

/**
 * `capture_note` v1: save text another app shares, or the owner captures, through Home as a note.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const captureNote = make({
  name: "capture_note",
  version: 1,
  title: "Save as a note",
  description: "Save shared text as a Linked Alpha note.",
  risk: "write",
  audiences: ["home"],
  resource: "note",
  input: CaptureInput,
  output: Note,
  job: job("note.capture")
})
