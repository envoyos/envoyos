import { assert, describe, it } from "@effect/vitest"
import { imageSize } from "../../../../src/modules/media/ImageSize.ts"
const IMAGE = new Uint8Array(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
))

describe("imageSize", () => {
  it("a 1×1 PNG: its type and size", () => {
    assert.deepStrictEqual(imageSize(IMAGE), { contentType: "image/png", width: 1, height: 1 })
  })

  it("a GIF header of 3×2: a GIF", () => {
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 3, 0, 2, 0, 0, 0, 0])

    assert.deepStrictEqual(imageSize(gif), { contentType: "image/gif", width: 3, height: 2 })
  })

  it("a JPEG whose frame says 640×480: a JPEG of that size", () => {
    const jpeg = new Uint8Array([
      0xff,
      0xd8, // start of image
      0xff,
      0xe0,
      0x00,
      0x04,
      0x00,
      0x00, // an APP0 segment of 2 bytes
      0xff,
      0xc0,
      0x00,
      0x11,
      0x08,
      0x01,
      0xe0,
      0x02,
      0x80,
      0x03 // start of frame: 480 high, 640 wide
    ])

    assert.deepStrictEqual(imageSize(jpeg), { contentType: "image/jpeg", width: 640, height: 480 })
  })

  it("a WebP (VP8X) of 1200×800: a WebP of that size", () => {
    const webp = new Uint8Array(30)
    webp.set([..."RIFF"].map((c) => c.charCodeAt(0)), 0)
    webp.set([..."WEBP"].map((c) => c.charCodeAt(0)), 8)
    webp.set([..."VP8X"].map((c) => c.charCodeAt(0)), 12)
    webp.set([0xaf, 0x04, 0x00, 0x1f, 0x03, 0x00], 24) // 1199 and 799, stored less one

    assert.deepStrictEqual(imageSize(webp), { contentType: "image/webp", width: 1200, height: 800 })
  })

  it("text: not an image", () => {
    assert.isUndefined(imageSize(new TextEncoder().encode("<html>not an image</html>")))
  })
})
