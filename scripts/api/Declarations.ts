/**
 * The public declarations of one built entry point, as a stable text report, and the breaks between two reports.
 * Reports hold signatures without comments, sorted by name, so only a change to a declaration's shape shows up.
 * @stability unstable
 * @since 0.0.1
 */
import { parseSync } from "oxc-parser"

/**
 * One top-level declaration of a built `.d.ts` file. `kind` is `local <kind>` for a declaration the file does not
 * export, such as the `_base` class TypeScript emits. A local counts as `stable` when a stable declaration names it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Declaration {
  readonly name: string
  readonly kind: string
  readonly stability: string
  readonly text: string
}

/**
 * A `stable` declaration that changed, was removed or lost its `stable` tag.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Break {
  readonly id: string
  readonly kind: string
  readonly change: "changed" | "removed" | "no longer stable"
}

interface Span {
  readonly start: number
  readonly end: number
}

interface Name {
  readonly name?: string
  readonly value?: string
}

interface Node extends Span {
  readonly type: string
  readonly kind?: string
  readonly id?: Name | null
  readonly declarations?: ReadonlyArray<{ readonly id: Name }>
  readonly declaration?: Node | null
  readonly specifiers?: ReadonlyArray<{ readonly local: Name; readonly exported: Name; readonly exportKind?: string }>
  readonly exportKind?: string
  readonly exported?: Name | null
  readonly source?: { readonly value: string } | null
}

const kinds: Record<string, string> = {
  TSDeclareFunction: "function",
  FunctionDeclaration: "function",
  ClassDeclaration: "class",
  TSInterfaceDeclaration: "interface",
  TSTypeAliasDeclaration: "type",
  TSEnumDeclaration: "enum",
  TSImportEqualsDeclaration: "import"
}

const nameOf = (name: Name | null | undefined) => name?.name ?? name?.value ?? ""

const stabilityOf = (doc: string | undefined) => doc?.match(/@stability\s+(\S+)/)?.[1]

const referencePattern = (name: string) => new RegExp("(?<![\\w$])" + name.replace(/[$]/g, "\\$") + "(?![\\w$])")

/**
 * Returns the declarations of one `.d.ts` file. Each takes the `@stability` of its own doc block, then of the module
 * doc block, then `unstable`. Imports are left out: a type that changes in another entry shows up in that entry's
 * report.
 * @stability unstable
 * @category parsing
 * @since 0.0.1
 */
export function declarations(text: string): Array<Declaration> {
  const { program, comments } = parseSync("entry.d.ts", text)
  const body = program.body as unknown as ReadonlyArray<Node>
  const docs = comments.filter((comment) => comment.type === "Block" && comment.value.startsWith("*"))

  const docOf = (node: Span) => {
    const doc = [...docs].reverse().find((comment) => comment.end <= node.start)
    return doc !== undefined && /^\s*$/.test(text.slice(doc.end, node.start)) ? doc : undefined
  }
  const first = body[0]
  const moduleDoc = first !== undefined && docs[0] !== undefined && docs[0].end <= first.start &&
      docs[0] !== docOf(first)
    ? docs[0]
    : undefined
  const fallback = stabilityOf(moduleDoc?.value) ?? "unstable"

  // Signatures only: a reworded doc comment is not an API change.
  const source = (node: Span) => {
    let out = ""
    let at = node.start
    for (const comment of comments) {
      if (comment.start < node.start || comment.end > node.end) continue
      out += text.slice(at, comment.start)
      at = comment.end
    }
    out += text.slice(at, node.end)
    return out.split("\n").map((line) => line.trimEnd()).filter((line) => line.trim() !== "").join("\n")
  }

  const found: Array<Declaration & { readonly local: boolean; readonly tagged: string | undefined }> = []
  const add = (
    name: string,
    kind: string,
    doc: { readonly value: string } | undefined,
    text: string,
    local = false
  ) => {
    const tagged = stabilityOf(doc?.value)
    found.push({ name, kind: local ? "local " + kind : kind, stability: tagged ?? fallback, text, local, tagged })
  }

  const declare = (node: Node, outer: Node, local: boolean) => {
    const doc = docOf(outer)
    if (node.type === "VariableDeclaration") {
      for (const { id } of node.declarations ?? []) add(nameOf(id), node.kind ?? "const", doc, source(outer), local)
      return
    }
    const kind = node.type === "TSModuleDeclaration" ? node.kind ?? "namespace" : kinds[node.type]
    if (kind !== undefined) add(nameOf(node.id), kind, doc, source(outer), local)
  }

  for (const node of body) {
    if (node.type === "ImportDeclaration") continue
    if (node.type === "ExportNamedDeclaration" && node.declaration) {
      declare(node.declaration, node, false)
      continue
    }
    if (node.type === "ExportNamedDeclaration") {
      const from = node.source ? " from \"" + node.source.value + "\"" : ""
      for (const specifier of node.specifiers ?? []) {
        const local = nameOf(specifier.local)
        const exported = nameOf(specifier.exported)
        const type = node.exportKind === "type" || specifier.exportKind === "type" ? "type " : ""
        const clause = local === exported ? local : local + " as " + exported
        // `export { a }` is documented where `a` is declared.
        const target = node.source ? undefined : body.find((other) => other !== node && namesOf(other).includes(local))
        add(exported, "export", docOf(target ?? node), "export " + type + "{ " + clause + " }" + from)
      }
      continue
    }
    if (node.type === "ExportAllDeclaration") {
      const name = node.exported ? nameOf(node.exported) : "*:" + (node.source?.value ?? "")
      add(name, node.exported ? "export * as" : "export *", docOf(node), source(node))
      continue
    }
    if (node.type === "ExportDefaultDeclaration") {
      add("default", "export default", docOf(node), source(node))
      continue
    }
    if (node.type === "TSExportAssignment") {
      add("=", "export =", docOf(node), source(node))
      continue
    }
    declare(node, node, true)
  }

  // A local takes `stable` from any stable declaration that names it, directly or through another local.
  const stable = new Set(found.filter((item) => !item.local && item.stability === "stable"))
  let grew = true
  while (grew) {
    grew = false
    for (const item of found) {
      if (!item.local || item.tagged !== undefined || stable.has(item)) continue
      const pattern = referencePattern(item.name)
      if (![...stable].some((user) => pattern.test(user.text))) continue
      stable.add(item)
      grew = true
    }
  }

  const merged = new Map<string, Declaration>()
  for (const item of found) {
    const stability = item.local && item.tagged === undefined
      ? (stable.has(item) ? "stable" : "unstable")
      : item.stability
    const key = item.kind + " " + item.name
    const previous = merged.get(key)
    // Overloads and merged namespaces share one entry, in source order.
    merged.set(key, {
      name: item.name,
      kind: item.kind,
      stability: previous?.stability ?? stability,
      text: previous ? previous.text + "\n" + item.text : item.text
    })
  }

  return [...merged.values()].sort(compare)
}

function namesOf(node: Node): Array<string> {
  const declaration = node.type === "ExportNamedDeclaration" ? node.declaration : node
  if (!declaration) return []
  if (declaration.declarations) return declaration.declarations.map(({ id }) => nameOf(id))
  return declaration.id ? [nameOf(declaration.id)] : []
}

const compare = (a: Declaration, b: Declaration) =>
  a.name < b.name ? -1 : a.name > b.name ? 1 : a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0

const fence = "```"

/**
 * Renders the report of one entry point, such as `@envoyos/sdk/Manifest`.
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export function renderReport(entry: string, items: ReadonlyArray<Declaration>): string {
  const sections = [...items].sort(compare).map((item) =>
    "## " + item.kind + " " + item.name + " (" + item.stability + ")\n\n" + fence + "ts\n" + item.text + "\n" + fence +
    "\n"
  )
  const header = "# " + entry + "\n\nGenerated by `pnpm api --update` from the built declarations. Do not edit.\n"
  return [header, ...sections].join("\n")
}

/**
 * Reads the declarations back from a report written by `renderReport`.
 * @stability unstable
 * @category parsing
 * @since 0.0.1
 */
export function parseReport(report: string): Array<Declaration> {
  const items: Array<Declaration> = []
  const lines = report.split("\n")
  for (let index = 0; index < lines.length; index++) {
    const heading = lines[index].match(/^## (.+) (\S+) \((\S+)\)$/)
    if (!heading) continue
    const open = lines.indexOf(fence + "ts", index)
    const close = lines.indexOf(fence, open + 1)
    if (open < 0 || close < 0) continue
    items.push({
      kind: heading[1],
      name: heading[2],
      stability: heading[3],
      text: lines.slice(open + 1, close).join("\n")
    })
    index = close
  }
  return items
}

/**
 * Returns the `stable` declarations of `previous` that `next` changed, removed or no longer tags `stable`. Added
 * declarations and changes to `unstable` ones are not breaks. Ids read `<entry>#<name>`.
 * @stability unstable
 * @category comparing
 * @since 0.0.1
 */
export function breaks(
  entry: string,
  previous: ReadonlyArray<Declaration>,
  next: ReadonlyArray<Declaration>
): Array<Break> {
  const current = new Map(next.map((item) => [item.kind + " " + item.name, item]))
  return previous.flatMap((item): Array<Break> => {
    if (item.stability !== "stable") return []
    const id = entry + "#" + item.name
    const now = current.get(item.kind + " " + item.name)
    if (now === undefined) return [{ id, kind: item.kind, change: "removed" }]
    if (now.stability !== "stable") return [{ id, kind: item.kind, change: "no longer stable" }]
    return now.text === item.text ? [] : [{ id, kind: item.kind, change: "changed" }]
  })
}
