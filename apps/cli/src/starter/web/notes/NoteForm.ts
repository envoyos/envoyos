/**
 * The generated `web/src/features/notes/model/noteForm.ts`: the editor's values and how a save is built from them.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `model/noteForm.ts` of the notes feature.
 * @internal
 */
export const noteForm = `import { NoteDraft } from "../../../../../shared/Api.ts"

// The editor validates with the server's own rules.
export const NoteForm = NoteDraft

export const emptyNote: typeof NoteForm.Type = { title: "", content: "" }

export interface Attempt {
  readonly draft: string
  readonly operation: string
}

// Retrying the same draft reuses its operation, so the server saves it once. A changed draft is a new save.
export function nextAttempt(previous: Attempt | undefined, values: typeof NoteForm.Type, operation: () => string) {
  const draft = JSON.stringify([values.title, values.content])

  return previous?.draft === draft ? previous : { draft, operation: operation() }
}
`
