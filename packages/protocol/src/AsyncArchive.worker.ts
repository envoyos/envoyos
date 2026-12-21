/**
 * Module worker that reads one ZIP off the page. It answers with the files, whose buffers it transfers, or with the
 * `PackageError` reason and detail.
 * @stability unstable
 * @since 0.0.1
 */
import { Result } from "effect"

import type { ArchiveAnswer, ArchiveRequest } from "./AsyncArchive.ts"
import { readArchive } from "./WallpaperArchive.ts"

addEventListener("message", ({ data }: MessageEvent<ArchiveRequest>) => {
  const read = readArchive(data.bytes, data.limit, data.entriesLimit)

  if (Result.isFailure(read)) {
    const { reason, detail } = read.failure
    return postMessage((detail === undefined ? { reason } : { reason, detail }) satisfies ArchiveAnswer)
  }

  const buffers = new Set(Object.values(read.success).map((content) => content.buffer))
  postMessage({ files: read.success } satisfies ArchiveAnswer, { transfer: [...buffers] })
})
