import { assert, describe, it } from "@effect/vitest"
import type { XMedia } from "@envoyos/tide-domain/x/XPost"
import { act } from "react"
import { createRoot } from "react-dom/client"

import { MediaGrid } from "../../../../src/tide/post/media-grid.tsx"
import { MEDIA_GRID_CSS, photoUrl } from "../../../fixtures/media-grid.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
document.head.append(Object.assign(document.createElement("style"), { textContent: MEDIA_GRID_CSS }))

const photo = (key: string, width: number, height: number): XMedia => ({
  kind: "photo",
  mediaKey: key,
  url: photoUrl(width, height),
  width,
  height,
  altText: null
})

const WIDE = (key: string) => photo(key, 1600, 1000)

const render = async (media: ReadonlyArray<XMedia>, sensitive = false) => {
  const host = document.body.appendChild(Object.assign(document.createElement("div"), { style: "width:400px" }))
  await act(async () => createRoot(host).render(<MediaGrid media={media} sensitive={sensitive} />))
  const grid = host.querySelector<HTMLElement>("[data-slot=media-grid]")!
  const size = (element: Element) => {
    const { width, height } = element.getBoundingClientRect()
    return [Math.round(width), Math.round(height)]
  }
  return { host, grid, frame: size(grid), cells: [...grid.children].filter((cell) => cell.tagName === "DIV").map(size) }
}

describe("MediaGrid", () => {
  it("keeps playback in place when a feed refresh returns the same video", async () => {
    // A local, silent PCM track lets Chromium seek without fetching X media.
    const url = URL.createObjectURL(
      new Blob([
        Uint8Array.from(atob("UklGRqR0AABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YYB0AAA="), (c) => c.charCodeAt(0)),
        new Uint8Array(29824).fill(128)
      ], { type: "audio/wav" })
    )
    const host = document.body.appendChild(document.createElement("div"))
    const root = createRoot(host)
    const media: ReadonlyArray<XMedia> = [{
      kind: "video",
      mediaKey: "refresh",
      width: 400,
      height: 225,
      altText: null,
      durationMs: 3728,
      posterUrl: photoUrl(400, 225),
      variants: [{ url, contentType: "video/mp4", bitrate: 64000 }]
    }]
    const show = () => root.render(<MediaGrid sensitive={false} media={structuredClone(media)} />)
    try {
      await act(async () => show())
      await act(async () => host.querySelector("button")!.click())
      const player = host.querySelector("video")!
      await act(async () => {
        player.muted = true
        await player.play()
        player.currentTime = 1
      })
      await act(async () => show())
      assert.isFalse(player.paused)
      assert.isAtLeast(player.currentTime, 1)
    } finally {
      await act(async () => root.unmount())
      host.remove()
      URL.revokeObjectURL(url)
    }
  })

  it("one photo keeps its own shape: 16:10 is 400 by 250", async () => {
    const { frame } = await render([WIDE("a")])
    assert.deepStrictEqual(frame, [400, 250])
  })

  it("one tall photo is held at 3:4", async () => {
    const { frame } = await render([photo("a", 1000, 3000)])
    assert.deepStrictEqual(frame, [400, 533])
  })

  it("two photos share a 16:9 frame side by side", async () => {
    const { frame, cells } = await render([WIDE("a"), WIDE("b")])
    assert.deepStrictEqual({ frame, cells }, { frame: [400, 225], cells: [[200, 225], [200, 225]] })
  })

  it("three photos: the first fills the left column, the others stack on the right", async () => {
    const { cells } = await render([WIDE("a"), WIDE("b"), WIDE("c")])
    assert.deepStrictEqual(cells, [[200, 225], [200, 113], [200, 113]])
  })

  it("four photos fill a two by two grid", async () => {
    const { cells } = await render([WIDE("a"), WIDE("b"), WIDE("c"), WIDE("d")])
    assert.deepStrictEqual(cells, [[200, 113], [200, 113], [200, 113], [200, 113]])
  })

  it("a fifth photo is left out, as X does", async () => {
    const { grid } = await render([WIDE("a"), WIDE("b"), WIDE("c"), WIDE("d"), WIDE("e")])
    assert.strictEqual(grid.dataset["count"], "4")
  })

  it("sensitive media stays out of reach until shown", async () => {
    const { grid } = await render([WIDE("a")], true)
    const cell = grid.querySelector("div")!
    assert.isTrue(cell.inert)

    await act(async () => grid.querySelector("button")!.click())

    assert.deepStrictEqual({ inert: cell.inert, button: grid.querySelector("button") }, { inert: false, button: null })
  })
})
