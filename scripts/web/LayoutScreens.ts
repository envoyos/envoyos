/**
 * Keep page code out of the chunks a layout or landing loads on every visit.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The fields of a bundler output chunk the check reads.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LayoutChunk {
  readonly type: "chunk"
  readonly fileName: string
  readonly imports: ReadonlyArray<string>
  readonly moduleIds: ReadonlyArray<string>
}

/**
 * List the modules `leaks` accepts in the static closure of the chunks that hold `layout`. The layout loads that
 * closure on every page, so a page's screen or atoms there ship with pages that never use them. `layout` is an absolute
 * path, and `leaks` receives absolute paths. A query such as `?tsr-split` is dropped from each module id. Each module is
 * listed once. An empty result passes.
 * @stability unstable
 * @category checks
 * @since 0.0.1
 */
export function modulesInLayout(
  output: ReadonlyArray<LayoutChunk | { readonly type: "asset" }>,
  layout: string,
  leaks: (path: string) => boolean
): ReadonlyArray<string> {
  const chunks = new Map(output.flatMap((item) => item.type === "chunk" ? [[item.fileName, item] as const] : []))
  const closure = new Set<string>()
  const visit = (file: string) => {
    const chunk = chunks.get(file)
    if (!chunk || closure.has(file)) return

    closure.add(file)
    chunk.imports.forEach(visit)
  }

  for (const chunk of chunks.values()) {
    if (chunk.moduleIds.some((id) => id.split("?")[0] === layout)) visit(chunk.fileName)
  }

  const paths = [...closure].flatMap((file) => chunks.get(file)?.moduleIds ?? []).map((id) => id.split("?")[0]!)

  return [...new Set(paths)].filter(leaks)
}

/**
 * Code a layout must not load. Paths are relative to the app root.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LayoutRule {
  /** The layout or landing route file, such as `src/routes/_app.tsx`. */
  readonly layout: string
  /** What the code is, for messages, such as "page atoms". */
  readonly name: string
  /** Matches the paths that must stay out. */
  readonly leaks: RegExp
  /** Path prefixes that still leak today. A prefix that no longer leaks fails as well, so the list only shrinks. */
  readonly known: ReadonlyArray<string>
}

/**
 * Check a rule against a build of the app at `root`, an absolute path. Returns one message for the modules that leak
 * and are not known, and one for each known prefix that no longer leaks.
 * @stability unstable
 * @category checks
 * @since 0.0.1
 */
export function layoutFailures(
  output: ReadonlyArray<LayoutChunk | { readonly type: "asset" }>,
  root: string,
  rule: LayoutRule
): ReadonlyArray<string> {
  const found = modulesInLayout(
    output,
    root + "/" + rule.layout,
    (path) => path.startsWith(root + "/") && rule.leaks.test(path.slice(root.length + 1))
  ).map((path) => path.slice(root.length + 1))
  const unknown = found.filter((path) => !rule.known.some((prefix) => path.startsWith(prefix)))
  const gone = rule.known.filter((prefix) => !found.some((path) => path.startsWith(prefix)))
  const failures: Array<string> = []

  if (unknown.length) failures.push(rule.layout + " loads " + rule.name + ": " + unknown.join(", "))
  if (gone.length) {
    failures.push(
      rule.layout + " no longer loads these " + rule.name + ", so drop them from its known leaks: " +
        gone.join(", ")
    )
  }

  return failures
}
