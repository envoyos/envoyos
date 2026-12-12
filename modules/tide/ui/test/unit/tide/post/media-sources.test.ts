import { assert, describe, it } from "@effect/vitest"

import { avatarSource, bannerSources, photoSources, videoSource } from "../../../../src/tide/post/media-sources.ts"

const PHOTO = "https://pbs.twimg.com/media/GdX1abc.jpg"
const at = (name: string) => `https://pbs.twimg.com/media/GdX1abc?format=jpg&name=${name}`

describe("photoSources", () => {
  it("a large photo lists every size X serves", () => {
    assert.deepStrictEqual(photoSources(PHOTO, 4096), {
      src: at("small"),
      srcSet: `${at("small")} 680w, ${at("medium")} 1200w, ${at("large")} 2048w`
    })
  })

  it("a photo between two sizes lists the next one at its own width", () => {
    assert.deepStrictEqual(photoSources(PHOTO, 1000), {
      src: at("small"),
      srcSet: `${at("small")} 680w, ${at("medium")} 1000w`
    })
  })

  it("a photo smaller than every size is one candidate", () => {
    assert.deepStrictEqual(photoSources(PHOTO, 400), { src: at("small"), srcSet: `${at("small")} 400w` })
  })

  it("a URL that already names a format keeps it", () => {
    assert.deepStrictEqual(
      photoSources("https://pbs.twimg.com/media/GdX1abc?format=png&name=orig", 500).src,
      "https://pbs.twimg.com/media/GdX1abc?format=png&name=small"
    )
  })

  it("another host is used as it is", () => {
    assert.deepStrictEqual(photoSources("https://example.com/a.jpg", 2000), {
      src: "https://example.com/a.jpg",
      srcSet: ""
    })
  })
})

describe("avatarSource", () => {
  const url = "https://pbs.twimg.com/profile_images/1/abc_normal.jpg"

  it.each([
    ["24px stays normal", 24, "https://pbs.twimg.com/profile_images/1/abc_normal.jpg"],
    ["36px takes bigger", 36, "https://pbs.twimg.com/profile_images/1/abc_bigger.jpg"],
    ["64px takes 200x200", 64, "https://pbs.twimg.com/profile_images/1/abc_200x200.jpg"],
    ["300px takes the largest", 300, "https://pbs.twimg.com/profile_images/1/abc_400x400.jpg"]
  ])("%s", (_, pixels, expected) => {
    assert.strictEqual(avatarSource(url, pixels), expected)
  })

  it("a URL without a size suffix is used as it is", () => {
    assert.strictEqual(avatarSource("https://example.com/me.png", 48), "https://example.com/me.png")
  })
})

describe("bannerSources", () => {
  it("lists X's banner sizes, replacing a size already in the URL", () => {
    assert.deepStrictEqual(bannerSources("https://pbs.twimg.com/profile_banners/1/2/600x200"), {
      src: "https://pbs.twimg.com/profile_banners/1/2/1080x360",
      srcSet:
        "https://pbs.twimg.com/profile_banners/1/2/600x200 600w, https://pbs.twimg.com/profile_banners/1/2/1080x360 1080w, https://pbs.twimg.com/profile_banners/1/2/1500x500 1500w"
    })
  })

  it("another host is used as it is", () => {
    assert.deepStrictEqual(bannerSources("https://example.com/banner.jpg"), {
      src: "https://example.com/banner.jpg",
      srcSet: ""
    })
  })
})

describe("videoSource", () => {
  const mp4 = (size: string, bitrate: number) => ({
    url: `https://video.twimg.com/ext_tw_video/1/pu/vid/avc1/${size}/a.mp4`,
    contentType: "video/mp4",
    bitrate
  })
  const hls = {
    url: "https://video.twimg.com/ext_tw_video/1/pu/pl/a.m3u8",
    contentType: "application/x-mpegURL",
    bitrate: null
  }
  const variants = [hls, mp4("1280x720", 2_176_000), mp4("480x270", 288_000), mp4("640x360", 832_000)]

  it("picks the smallest MP4 that covers the width", () => {
    assert.deepStrictEqual(videoSource(variants, 600), { kind: "mp4", url: mp4("640x360", 0).url })
  })

  it("picks the largest MP4 when none covers the width", () => {
    assert.deepStrictEqual(videoSource(variants, 2400), { kind: "mp4", url: mp4("1280x720", 0).url })
  })

  it("picks the highest bitrate when the URLs carry no size", () => {
    const unsized = [
      { url: "https://video.twimg.com/tweet_video/a.mp4", contentType: "video/mp4", bitrate: 0 },
      { url: "https://video.twimg.com/tweet_video/b.mp4", contentType: "video/mp4", bitrate: 900 }
    ]
    assert.deepStrictEqual(videoSource(unsized, 600), { kind: "mp4", url: "https://video.twimg.com/tweet_video/b.mp4" })
  })

  it("falls back to the HLS playlist when there is no MP4", () => {
    assert.deepStrictEqual(videoSource([hls], 600), { kind: "hls", url: hls.url })
  })

  it("is null with nothing playable", () => {
    assert.isNull(videoSource([], 600))
  })
})
