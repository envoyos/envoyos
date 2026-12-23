/**
 * The cost of one landing route in a web build: compressed bytes, files and the chunks that load in a second wave.
 * @stability unstable
 * @since 0.0.1
 */
import { type BuildAsset, type BuildChunk, landingGraph } from "@envoyos/runtime/Server"
import { gzipSync } from "node:zlib"

/**
 * One file of a Vite build output, with the chunk's code.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type OutputFile = (BuildChunk & { readonly code: string }) | BuildAsset

/**
 * One landing route and its limits.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Landing {
  /** The route, for messages. */
  readonly route: string
  /** The HTML document the edge serves for the route, such as `index.html` or `auth.html`. */
  readonly document: string
  /** Source paths relative to the app root whose code must run before the page is useful. */
  readonly modules: ReadonlyArray<string>
  /** Compressed limit for the document, JavaScript and CSS together. */
  readonly bytes: number
  /** Optional limit on the JavaScript and CSS files the landing loads. */
  readonly files?: number | undefined
}

/**
 * What one landing costs.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LandingCost {
  /** Gzip bytes of the document and every counted file, compressed one by one. */
  readonly bytes: number
  /** The counted JavaScript and CSS files. */
  readonly files: ReadonlyArray<string>
  /** Counted files the document neither loads nor links with a preload. Each one is a second request wave. */
  readonly late: ReadonlyArray<string>
  /** Landing modules no chunk holds, such as a renamed route file. The landing would pass without their code. */
  readonly missing: ReadonlyArray<string>
}

/**
 * Measure a landing against the build output. `root` is the app directory that `landing.modules` are relative to.
 * @stability unstable
 * @category building
 * @since 0.0.1
 */
export const landingCost = (
  output: ReadonlyArray<OutputFile>,
  landing: Landing,
  root: string
): LandingCost => {
  const modules = landing.modules.map((module) => root + "/" + module)
  const graph = landingGraph(output, modules)
  const built = new Set(
    output.flatMap((file) => file.type === "chunk" ? file.moduleIds.map((id) => id.split("?")[0]) : [])
  )
  const document = output.find((file) => file.fileName === landing.document)
  const html = document?.type === "asset" ? String(document.source) : ""
  const linked = new Set(
    [...html.matchAll(/<link rel="(?:modulepreload|preload|stylesheet)"[^>]*? href="\/([^"]+)"/g)].map((match) =>
      match[1]
    )
  )
  const counted = new Set(graph.files)
  const bytes = output
    .filter((file) => file === document || counted.has(file.fileName))
    .reduce((sum, file) => sum + gzipSync(file.type === "chunk" ? file.code : file.source).length, 0)

  return {
    bytes,
    files: graph.files,
    late: graph.preload.filter((file) => !linked.has(file)),
    missing: landing.modules.filter((_, index) => !built.has(modules[index]))
  }
}
