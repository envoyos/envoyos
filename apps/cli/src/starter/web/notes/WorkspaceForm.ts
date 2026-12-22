/**
 * The generated `web/src/features/notes/model/workspaceForm.ts`: the name of a shared list.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `model/workspaceForm.ts` of the notes feature.
 * @internal
 */
export const workspaceForm = `import { Schema } from "effect"

// The same names the Console invitation accepts. Names that start with test- belong to testers.
export const WorkspaceForm = Schema.Struct({
  name: Schema.String.check(
    Schema.makeFilter((name) =>
      /^[a-z][a-z0-9-]{0,47}$/.test(name) ||
      "Start with a lowercase letter. Use up to 48 lowercase letters, digits or hyphens."
    ),
    Schema.makeFilter((name) => !name.startsWith("test-") || "Names that start with test- are for testers.")
  )
})
`
