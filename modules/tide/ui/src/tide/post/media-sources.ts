import type { XMedia } from "@envoyos/tide-domain/x/XPost"

/** An image's `src` and `srcSet` (empty when the host serves one size). */
export interface ImageSources {
  readonly src: string
  readonly srcSet: string
}

/** The widths X serves an image at through `name=`. */
const NAMED_WIDTHS = [["small", 680], ["medium", 1200], ["large", 2048]] as const

const IMAGE_PATH = /^(.+?)\.(jpe?g|png|webp)$/

/**
 * A photo or poster on X's image host at each size X serves (`small` 680, `medium` 1200, `large` 2048), up to the
 * image's own `width`, which is listed last when it falls between two sizes. Any other URL is used as it is.
 */
export const photoSources = (url: string, width: number): ImageSources => {
  const parsed = URL.parse(url)
  if (parsed === null || parsed.hostname !== "pbs.twimg.com") {
    return { src: url, srcSet: "" }
  }
  const path = IMAGE_PATH.exec(parsed.pathname)
  const base = `${parsed.origin}${path?.[1] ?? parsed.pathname}`
  const formatParam = path?.[2] ?? parsed.searchParams.get("format") ?? "jpg"
  const at = (name: string) => `${base}?format=${formatParam === "jpeg" ? "jpg" : formatParam}&name=${name}`

  const smaller = NAMED_WIDTHS.filter(([, size]) => size < width)
  const next = NAMED_WIDTHS.find(([, size]) => size >= width)
  const candidates = [
    ...smaller.map(([name, size]) => `${at(name)} ${size}w`),
    ...(next === undefined ? [] : [`${at(next[0])} ${width}w`])
  ]
  return { src: at(smaller.length > 0 ? "small" : (next?.[0] ?? "large")), srcSet: candidates.join(", ") }
}

/** The sizes X serves a profile image at, smallest first. */
const AVATAR_SIZES = [["normal", 48], ["bigger", 73], ["200x200", 200], ["400x400", 400]] as const

/** A profile image at the smallest size X serves that stays sharp at `cssPixels` on a 2x screen. */
export const avatarSource = (url: string, cssPixels: number): string => {
  const match = /_(?:normal|bigger|mini|200x200|400x400)(\.\w+)$/.exec(url)
  if (match === null) {
    return url
  }
  const [name] = AVATAR_SIZES.find(([, size]) => size >= cssPixels * 2) ?? AVATAR_SIZES[3]
  return `${url.slice(0, match.index)}_${name}${match[1] ?? ""}`
}

/** A profile banner at the sizes X serves (600, 1080, 1500 wide). Any other URL is used as it is. */
export const bannerSources = (url: string): ImageSources => {
  if (!url.startsWith("https://pbs.twimg.com/profile_banners/")) {
    return { src: url, srcSet: "" }
  }
  const base = url.replace(/\/\d+x\d+$/, "")
  return {
    src: `${base}/1080x360`,
    srcSet: `${base}/600x200 600w, ${base}/1080x360 1080w, ${base}/1500x500 1500w`
  }
}

type Playable = Extract<XMedia, { readonly kind: "video" | "gif" }>

/** What a player loads: an MP4 file, or an HLS playlist when X sent no MP4. */
export type VideoSource =
  | { readonly kind: "mp4"; readonly url: string }
  | { readonly kind: "hls"; readonly url: string }

const widthOf = (url: string): number | null => {
  const size = /\/(\d+)x(\d+)\//.exec(url)
  return size === null ? null : Number(size[1])
}

/**
 * The MP4 to play at `pixels` wide (the player's width times the device's pixel ratio): the smallest whose width,
 * read from X's URL, covers it, else the largest; by bitrate when the URLs carry no size. The HLS playlist only when
 * there is no MP4; `null` when there is neither.
 */
export const videoSource = (variants: Playable["variants"], pixels: number): VideoSource | null => {
  const files = variants
    .filter((variant) => variant.contentType === "video/mp4")
    .map((variant) => ({ url: variant.url, width: widthOf(variant.url), bitrate: variant.bitrate ?? 0 }))
  if (files.length > 0) {
    const sized = files.every((file) => file.width !== null)
    const ordered = files.toSorted((a, b) => sized ? (a.width ?? 0) - (b.width ?? 0) : a.bitrate - b.bitrate)
    const pick = sized ? ordered.find((file) => (file.width ?? 0) >= pixels) ?? ordered.at(-1) : ordered.at(-1)
    return pick === undefined ? null : { kind: "mp4", url: pick.url }
  }
  const playlist = variants.find((variant) =>
    variant.contentType.toLowerCase() === "application/x-mpegurl" || /\.m3u8(?:\?|$)/.test(variant.url)
  )
  return playlist === undefined ? null : { kind: "hls", url: playlist.url }
}
