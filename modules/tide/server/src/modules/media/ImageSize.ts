// What an uploaded image really is, from its first bytes: its type and its size in pixels. A draft's upload is
// confirmed only when the file is the image type it was announced as.

/**
 * An image's type and size, read from its header.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ImageSize {
  readonly contentType: "image/png" | "image/jpeg" | "image/gif" | "image/webp"
  readonly width: number
  readonly height: number
}

const ascii = (bytes: Uint8Array, at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length))

/**
 * The type and size of the image in `bytes`, or `undefined` when they aren't a PNG, JPEG, GIF or WebP it can read.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const imageSize = (bytes: Uint8Array): ImageSize | undefined => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

  if (bytes.length >= 24 && ascii(bytes, 1, 3) === "PNG" && ascii(bytes, 12, 4) === "IHDR") {
    return { contentType: "image/png", width: view.getUint32(16), height: view.getUint32(20) }
  }
  if (bytes.length >= 10 && ascii(bytes, 0, 3) === "GIF") {
    return { contentType: "image/gif", width: view.getUint16(6, true), height: view.getUint16(8, true) }
  }
  if (bytes.length >= 30 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    const chunk = ascii(bytes, 12, 4)
    if (chunk === "VP8X") {
      return {
        contentType: "image/webp",
        width: 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16)),
        height: 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16))
      }
    }
    if (chunk === "VP8 ") {
      return {
        contentType: "image/webp",
        width: view.getUint16(26, true) & 0x3fff,
        height: view.getUint16(28, true) & 0x3fff
      }
    }
    if (chunk === "VP8L") {
      const bits = view.getUint32(21, true)
      return { contentType: "image/webp", width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
    }
    return undefined
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    // A JPEG's size is in its start-of-frame segment: walk the segments to it.
    let at = 2
    while (at + 9 < bytes.length) {
      if (bytes[at] !== 0xff) return undefined
      const marker = bytes[at + 1]!
      const length = view.getUint16(at + 2)
      const startOfFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
      if (startOfFrame) {
        return { contentType: "image/jpeg", height: view.getUint16(at + 5), width: view.getUint16(at + 7) }
      }
      at += 2 + length
    }
  }
  return undefined
}
