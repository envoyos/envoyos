/**
 * Keep page screens out of a signed-in layout's chunks, which load on every page.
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
 * List the modules under any of `folders` in the static closure of the chunks that hold `layout`. The layout loads
 * that closure on every page, so a screen there ships with pages that never show it. `layout` and `folders` are
 * absolute path prefixes. A `?tsr-split` query on a module id is ignored. An empty result passes.
 * @stability unstable
 * @category checks
 * @since 0.0.1
 */
export function screensInLayout(
  output: ReadonlyArray<LayoutChunk | { readonly type: "asset" }>,
  layout: string,
  folders: ReadonlyArray<string>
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

  return [...closure].flatMap((file) => chunks.get(file)?.moduleIds ?? [])
    .filter((id) => folders.some((folder) => id.startsWith(folder)))
}
