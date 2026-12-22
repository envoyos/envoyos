/**
 * Resolve trusted source files without collecting stack strings or request paths.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { ScriptLocation } from "@envoyos/protocol/BrowserTelemetry"
import { Effect, FileSystem, Path } from "effect"
import { SourceMap } from "node:module"

import { ReportError } from "./ReportError.ts"

/**
 * One source coordinate in a release artifact. Lines and columns start at one.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Frame = typeof ScriptLocation.Type

/**
 * Keep only the first application frame and discard machine-specific paths.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const serverFrame = (error: unknown): Frame | undefined => {
  if (!(error instanceof Error)) return undefined

  for (const line of error.stack?.split("\n").slice(1, 30) ?? []) {
    const match =
      /\/(apps\/server|(?:core|packages)\/[a-z-]+)\/(dist|src)\/((?:[\w-]+\/)*[\w-]+\.[jt]s):(\d+):(\d+)\)?$/.exec(line)

    if (match) {
      return { file: match[1] + "/" + match[2] + "/" + match[3], line: Number(match[4]), column: Number(match[5]) }
    }
  }

  return undefined
}

/**
 * Map coordinates against the private artifact for this exact app and revision.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const resolveFrame = Effect.fnUntraced(function*(
  root: string,
  revision: string,
  app: string,
  frame: Frame
) {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path
  const path = join(root, revision, app, frame.file + ".map")

  if (!(yield* fs.exists(path))) return undefined

  const stat = yield* fs.stat(path)

  if (stat.size > BigInt(8 * 1024 * 1024)) return undefined

  const text = yield* fs.readFileString(path)

  // `SourceMap` throws on a payload that is not a version 3 source map.
  return yield* Effect.try({
    try: () => {
      const mapping = new SourceMap(JSON.parse(text)).findEntry(frame.line - 1, frame.column - 1)

      if (!("originalSource" in mapping)) return undefined

      const file = mapping.originalSource.split("/").at(-1)

      if (!file || !/^[\w.-]{1,128}\.[jt]sx?$/.test(file)) return undefined

      return { file, line: mapping.originalLine + 1, column: mapping.originalColumn + 1 }
    },
    catch: () => new ReportError({ reason: "SourceMap" })
  })
})
