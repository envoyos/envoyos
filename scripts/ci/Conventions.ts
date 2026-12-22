/**
 * Counts AGENTS.md conventions that lint cannot see: module and export TSDoc, import groups, self-contained
 * inline programs, display formatting outside `@envoyos/ui/format` and middle dots in interface copy. Every rule
 * applies to every scanned file.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Schema } from "effect"
import { Command } from "effect/cli"
import { parseSync } from "oxc-parser"

class ConventionsFailed extends Schema.TaggedError<ConventionsFailed>("@envoyos/scripts/ci/ConventionsFailed")(
  "ConventionsFailed",
  {
    message: Schema.String,
    problems: Schema.Array(Schema.String)
  }
) {}

/**
 * One convention break at a line of a workspace-relative file.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Violation {
  readonly rule: "tsdoc-module" | "tsdoc-export" | "import-groups" | "inline-program" | "local-formatter" | "middle-dot"
  readonly file: string
  readonly line: number
}

interface Span {
  readonly start: number
  readonly end: number
}

interface Statement extends Span {
  readonly type: string
  readonly source?: unknown
  readonly importKind?: string
  readonly declaration?: Declaration | null
  readonly specifiers?: ReadonlyArray<{ readonly local: { readonly name?: string } }>
}

interface Declaration extends Statement {
  readonly name?: string
  readonly id?: { readonly name?: string } | null
  readonly declarations?: ReadonlyArray<{ readonly id: { readonly name?: string } }>
}

// Browser code that shows times, dates and numbers formats them through `@envoyos/ui/format`, which owns the
// locale, zone and clock choice. Matches are counted per file, so moving a call within a file needs no update. Wallpaper
// rotation reads wall-clock parts for time zone arithmetic and shows none of them; Effect's `DateTime` would do the
// same for 1.5 KiB more on both Home landings.
const formatterScope = /^(apps\/(console|home|share)\/src|packages\/(ui|react-host)\/src)\//
const formatterExempt = new Set(["packages/ui/src/format.ts", "apps/home/src/features/wallpapers/model/rotation.ts"])
const localFormatter =
  /\btoLocale(?:Time|Date)?String\(|\bnew Intl\.(?:DateTimeFormat|NumberFormat|RelativeTimeFormat)\b/g

// AGENTS.md: labels, statuses, dates and counts are never joined with middle dots or bullets, in any surface.
const copyScope = /^(apps\/|packages\/(ui|react-host)\/src\/)/
const middleDot = /[\u00b7\u2022]|\\u00[bB]7|\\u2022|&middot;|&bull;|&#183;/g

const lineOf = (text: string, offset: number) => text.slice(0, offset).split("\n").length

const names = (node: Declaration) =>
  node.declarations
    ? node.declarations.flatMap(({ id }) => id.name === undefined ? [] : [id.name])
    : node.id?.name === undefined
    ? []
    : [node.id.name]

const hasDescription = (doc: string) => /^\s*\*?\s*[^@\s*]/m.test(doc)

const hasTags = (doc: string, tags: ReadonlyArray<string>) => tags.every((tag) => doc.includes(tag))

function inspectFile(file: string, text: string): Array<Violation> {
  const { program, comments } = parseSync(file, text)
  const body = program.body as unknown as ReadonlyArray<Statement>
  const docs = comments.filter((comment) => comment.type === "Block" && comment.value.startsWith("*"))
  const violations: Array<Violation> = []
  const report = (rule: Violation["rule"], offset: number) =>
    violations.push({ rule, file, line: lineOf(text, offset) })

  const first = body[0]
  if (first === undefined) return violations

  const moduleDoc = docs[0] !== undefined && docs[0].end <= first.start ? docs[0] : undefined
  if (!moduleDoc || !hasDescription(moduleDoc.value) || !hasTags(moduleDoc.value, ["@stability", "@since"])) {
    report("tsdoc-module", first.start)
  }

  // The doc block directly above a statement. Line comments such as lint directives may sit between them.
  const docOf = (node: Span) => {
    const doc = [...docs].reverse().find((comment) => comment.end <= node.start)
    if (doc === undefined || doc === moduleDoc) return undefined
    const gap = text.slice(doc.end, node.start).replace(/\/\/[^\n]*/g, "")
    return /^\s*$/.test(gap) ? doc.value : undefined
  }
  const checkDoc = (node: Span) => {
    const doc = docOf(node)
    const documented = doc !== undefined &&
      (doc.includes("@internal") || (hasDescription(doc) && hasTags(doc, ["@stability", "@category", "@since"])))
    if (!documented) report("tsdoc-export", node.start)
  }

  const local = new Map<string, Statement>()
  for (const statement of body) {
    for (const name of names(statement as Declaration)) local.set(name, statement)
  }

  let previous: string | undefined
  for (const statement of body) {
    const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : undefined
    if (statement.type === "ExportDefaultDeclaration") {
      // `export default rule` is documented where `rule` is declared.
      const name = statement.declaration?.type === "Identifier" ? statement.declaration.name : undefined
      checkDoc((name === undefined ? undefined : local.get(name)) ?? statement)
    }
    if (declaration && declaration.type !== "TSModuleDeclaration") {
      const [name] = names(declaration)
      // Overloads share the doc of their first signature.
      const overload = /Function/.test(declaration.type) && name !== undefined && name === previous
      if (!overload) checkDoc(statement)
      previous = /Function/.test(declaration.type) ? name : undefined
    }
    if (statement.type === "ExportNamedDeclaration" && !declaration && !statement.source) {
      for (const { local: { name } } of statement.specifiers ?? []) {
        const target = name === undefined ? undefined : local.get(name)
        if (target) checkDoc(target)
      }
    }
  }

  const imports = body.filter((statement) => statement.type === "ImportDeclaration")
  const isRelative = (statement: Statement) => String((statement.source as { value: string }).value).startsWith(".")
  const relative = imports.findIndex(isRelative)
  if (relative > 0 && !isRelative(imports[relative - 1])) {
    const gap = text.slice(imports[relative - 1].end, imports[relative].start)
    if (!/\n[ \t]*\n/.test(gap)) report("import-groups", imports[relative].start)
  }
  const last = imports.at(-1)
  if (last !== undefined && last !== body.at(-1) && !/^[^\n]*\n[ \t]*\n/.test(text.slice(last.end))) {
    report("import-groups", last.end)
  }

  // Callers serialize each function of an inline program with its source text, so the module may hold nothing
  // else a function could reference: only type imports, types and exported functions, and no dynamic import.
  if (/\/inline\//.test(file)) {
    for (const statement of body) {
      const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : statement
      const allowed = statement.type === "ImportDeclaration"
        ? statement.importKind === "type"
        : declaration !== null && declaration !== undefined &&
          (/^TS(Interface|TypeAlias)Declaration$/.test(declaration.type) ||
            statement.type === "ExportNamedDeclaration" && declaration.type === "FunctionDeclaration")
      if (!allowed) report("inline-program", statement.start)
    }
    // Compilers rewrite a dynamic import into a call to a helper the serialized function cannot reach.
    for (const match of text.matchAll(/\bimport\s*\(/g)) report("inline-program", match.index)
  }

  if (formatterScope.test(file) && !formatterExempt.has(file)) {
    for (const match of text.matchAll(localFormatter)) report("local-formatter", match.index)
  }
  if (copyScope.test(file)) {
    for (const match of text.matchAll(middleDot)) report("middle-dot", match.index)
  }

  return violations
}

/**
 * Returns the convention breaks in a map of workspace-relative paths to source text.
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export function inspectConventions(sources: ReadonlyMap<string, string>): Array<Violation> {
  return [...sources].flatMap(([file, text]) => inspectFile(file, text))
}

const scan = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const files = yield* fs.glob([
    "{apps,core,packages,scripts,fixtures}/**/*.{ts,tsx}",
    "!**/{dist,coverage,research,node_modules,.output,test,typetest}/**",
    "!**/*.{test,spec}.{ts,tsx}",
    "!**/*.d.ts",
    "!apps/e2e/**",
    "!apps/server/drizzle/**",
    "!**/routeTree.gen.ts",
    "!**/{vite.config,commitlint.config}.ts",
    "!**/{vitest,drizzle}*.ts"
  ])
  const sources = yield* Effect.forEach(
    files,
    (file) => fs.readFileString(file).pipe(Effect.map((text) => [file, text] as const)),
    { concurrency: 16 }
  )

  return inspectConventions(new Map(sources))
})

/**
 * Fails when any scanned file breaks a convention, listing each break by file and line.
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const conventions = Command.make("conventions", {}, () =>
  Effect.gen(function*() {
    const violations = yield* scan
    const problems = violations.map(({ rule, file, line }) => file + ":" + line + ": " + rule)
    if (problems.length > 0) {
      return yield* new ConventionsFailed({ message: "Convention checks failed:\n" + problems.join("\n"), problems })
    }

    yield* Console.log("Convention checks passed")
  }))
