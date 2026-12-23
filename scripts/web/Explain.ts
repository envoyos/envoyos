/**
 * Where a landing's compressed bytes come from, by source module and by package, for `WEB_EXPLAIN=1`.
 * @stability unstable
 * @since 0.0.1
 */
import { gzipSync } from "node:zlib"

/**
 * The fields of a bundler output chunk the report reads.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ExplainedChunk {
  readonly type: "chunk"
  readonly fileName: string
  readonly code: string
  readonly modules: Readonly<Record<string, { readonly renderedLength: number }>>
}

/**
 * One line of the report: a module or package and its share of the landing's compressed bytes.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Share {
  readonly name: string
  readonly bytes: number
}

/**
 * The largest modules and packages of a landing.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Explanation {
  readonly modules: ReadonlyArray<Share>
  readonly packages: ReadonlyArray<Share>
}

// `node_modules/.pnpm/<store>/node_modules/@scope/name/…` and a workspace `packages/<name>/…` both name a package.
// Anything else is the app's own code.
const packageOf = (path: string) => {
  const installed = path.match(/.*\/node_modules\/((?:@[^/]+\/)?[^/]+)/)
  if (installed) return installed[1]!

  const workspace = path.match(/\/(?:packages|core)\/([^/]+)\//)
  return workspace ? "@envoyos/" + workspace[1] : "app"
}

const top = (totals: Map<string, number>, count: number): ReadonlyArray<Share> =>
  [...totals].map(([name, bytes]) => ({ name, bytes: Math.round(bytes) })).sort((a, b) => b.bytes - a.bytes)
    .slice(0, count)

/**
 * Split each counted chunk's gzip size over its modules by their rendered length, then sum by module and by package.
 * Gzip is not additive, so each share is an estimate scaled to its chunk. `root` is stripped from module paths, and a
 * query such as `?tsr-split` is dropped. Installed modules are named from their package and workspace modules from
`packages/` or `core/`. Files that are not chunks, such as CSS, are left out.
 * @stability unstable
 * @category building
 * @since 0.0.1
 */
export const explain = (
  output: ReadonlyArray<ExplainedChunk | { readonly type: "asset" }>,
  files: ReadonlyArray<string>,
  root: string,
  count = 15
): Explanation => {
  const counted = new Set(files)
  const modules = new Map<string, number>()
  const packages = new Map<string, number>()

  for (const chunk of output) {
    if (chunk.type !== "chunk" || !counted.has(chunk.fileName)) continue

    const entries = Object.entries(chunk.modules)
    const rendered = entries.reduce((sum, [, module]) => sum + module.renderedLength, 0)
    if (!rendered) continue

    const compressed = gzipSync(chunk.code).length
    for (const [id, module] of entries) {
      const path = id.split("?")[0]!.replace(/^\0/, "")
      const bytes = compressed * module.renderedLength / rendered
      const name = path.includes("/node_modules/")
        ? path.replace(/.*\/node_modules\//, "")
        : path.startsWith(root + "/")
        ? path.slice(root.length + 1)
        : path.replace(/.*\/(packages|core)\//, "$1/")

      modules.set(name, (modules.get(name) ?? 0) + bytes)
      packages.set(packageOf(path), (packages.get(packageOf(path)) ?? 0) + bytes)
    }
  }

  return { modules: top(modules, count), packages: top(packages, count) }
}
