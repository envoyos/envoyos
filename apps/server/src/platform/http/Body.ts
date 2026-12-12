import type { IncomingMessage } from "node:http"

const limit = 64 * 1024
// Check actual bytes as well as Content-Length. A chunked sender can omit the latter.
export async function readBody(request: IncomingMessage) {
  if (Number(request.headers["content-length"]) > limit) return null
  const chunks: Array<Buffer> = []
  let length = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length
    if (length > limit) return null
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
