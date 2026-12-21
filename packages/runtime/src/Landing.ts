/**
 * The files a browser loads before a landing route is useful, read from a Vite build output. The asset plugin
 * preloads them and the web budget counts them, so both read the same graph.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * One JavaScript chunk of a Vite build, as the bundle and `build()` report it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface BuildChunk {
  readonly type: "chunk"
  readonly fileName: string
  readonly isEntry: boolean
  readonly imports: ReadonlyArray<string>
  readonly moduleIds: ReadonlyArray<string>
  readonly viteMetadata?: { readonly importedCss: ReadonlySet<string> } | undefined
}

/**
 * One emitted file of a Vite build that is not a chunk, such as CSS or an HTML document.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface BuildAsset {
  readonly type: "asset"
  readonly fileName: string
  readonly source: string | Uint8Array
}

/**
 * The JavaScript and CSS a landing loads.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LandingGraph {
  /** Every counted file: the entry's static closure, then the landing chunks and their static imports. */
  readonly files: ReadonlyArray<string>
  /** The counted files outside the entry's static closure. A document must link them or they load in a second wave. */
  readonly preload: ReadonlyArray<string>
}

/**
 * Walk the landing graph. The roots are the entry chunks and every chunk holding one of `modules`, given as absolute
 * paths. A split route module such as `index.tsx?tsr-split=component` counts as its file. From each root the walk
 * follows static imports and imported CSS. Dynamic imports into chunks without a landing module stay lazy.
 * @stability unstable
 * @category building
 * @since 0.0.1
 */
export const landingGraph = (
  output: Iterable<BuildChunk | BuildAsset>,
  modules: ReadonlyArray<string>
): LandingGraph => {
  const chunks = new Map<string, BuildChunk>()
  for (const file of output) if (file.type === "chunk") chunks.set(file.fileName, file)

  const visited = new Set<string>()
  const visit = (fileName: string) => {
    if (visited.has(fileName)) return
    visited.add(fileName)

    const chunk = chunks.get(fileName)
    chunk?.imports.forEach(visit)
    chunk?.viteMetadata?.importedCss.forEach(visit)
  }

  for (const chunk of chunks.values()) if (chunk.isEntry) visit(chunk.fileName)
  const entry = new Set(visited)

  for (const chunk of chunks.values()) {
    if (chunk.moduleIds.some((id) => modules.includes(id.split("?")[0]!))) visit(chunk.fileName)
  }

  return { files: [...visited], preload: [...visited].filter((file) => !entry.has(file)) }
}
