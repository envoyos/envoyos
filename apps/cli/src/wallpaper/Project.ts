/**
 * Read a static wallpaper tree without following links or bundling tooling and dotfiles.
 * @stability unstable
 * @since 0.0.1
 */
import type { PackageError } from "@envoyos/protocol/Wallpaper"
import { checkPath, maxBytes, maxEntries, pack, unpack } from "@envoyos/protocol/WallpaperArchive"
import { ByteSize, Effect, FileSystem, Path, type Result } from "effect"

import { CliUsage } from "../Failure.ts"

const checked = <A>(result: Result.Result<A, PackageError>) =>
  Effect.fromResult(result).pipe(Effect.mapError((error) => new CliUsage({ message: error.message })))

const read = Effect.fnUntraced(function*(input: string, metadataOnly = false) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = path.resolve(input)
  const info = yield* fs.lstat(root)
  const name = path.basename(root).replace(/\.(envoywall|zip)$/i, "")

  if (info.type === "File") {
    if (ByteSize.toBigInt(info.size) > maxBytes) {
      return yield* new CliUsage({ message: "Keep the archive under 64 MiB." })
    }

    const bytes = yield* fs.readFile(root)

    return { root, bytes, ...yield* checked(unpack(bytes, name)) }
  }
  if (info.type !== "Directory") return yield* new CliUsage({ message: "Choose a directory or wallpaper archive." })

  const files: Record<string, Uint8Array> = Object.create(null)
  const folders = [""]
  const stamps: Array<string> = []
  let size = 0

  while (folders.length) {
    const prefix = folders.pop()!

    for (const file of (yield* fs.readDirectory(path.join(root, prefix))).sort()) {
      if (file.startsWith(".") || file === "node_modules" || file.endsWith(".envoywall")) continue

      const key = prefix + file
      yield* checked(checkPath(key))
      const target = path.join(root, key)
      const stat = yield* fs.lstat(target)

      if (stat.type === "Directory") {
        folders.push(key + "/")
        continue
      }
      if (stat.type !== "File") return yield* new CliUsage({ message: "Remove links and special files: " + key })

      size += ByteSize.toNumberUnsafe(stat.size)
      if (size > maxBytes || stamps.length >= maxEntries) {
        return yield* new CliUsage({ message: "Use at most 256 files and 64 MiB." })
      }

      stamps.push(key + ":" + String(stat.size) + ":" + (stat.mtime._tag === "Some" ? stat.mtime.value.getTime() : 0))
      if (!metadataOnly) files[key] = yield* fs.readFile(target)
    }
  }

  if (metadataOnly) return { root, version: JSON.stringify(stamps) }

  const bytes = yield* checked(pack(files, name))

  return { root, bytes, ...yield* checked(unpack(bytes, name)) }
})

/**
 * Reads and packs a wallpaper folder, failing when it has no wallpaper metadata.
 * @internal
 */
export const project = Effect.fnUntraced(function*(input: string) {
  const contents = yield* read(input)

  if (!("manifest" in contents)) return yield* new CliUsage({ message: "Missing wallpaper metadata." })

  return contents
})

/**
 * Returns a stamp of file names, sizes and times that changes when the wallpaper folder changes.
 * @internal
 */
export const revision = Effect.fnUntraced(function*(directory: string) {
  return (yield* read(directory, true)).version
})

/**
 * Creates a starter web wallpaper in a folder named after its id.
 * @internal
 */
export const create = Effect.fnUntraced(function*(directory: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const name = path.basename(path.resolve(directory))
  const id = /^\d/.test(name) ? "wall-" + name : name

  if (!/^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/.test(id)) {
    return yield* new CliUsage({ message: "Use a short folder name like forest-rain." })
  }

  const manifest = {
    schemaVersion: 1,
    id,
    name: id.replaceAll("-", " "),
    author: "You",
    version: "1.0.0",
    type: "web",
    entry: "index.html",
    settings: {
      sky: { type: "color", label: "Sky", default: "#182444" },
      glow: { type: "slider", label: "Glow", min: 5, max: 100, default: 62 },
      stars: { type: "toggle", label: "Stars", default: true }
    }
  }

  yield* fs.makeDirectory(directory)
  yield* fs.writeFileString(path.join(directory, "wallpaper.json"), JSON.stringify(manifest, null, 2) + "\n", {
    flag: "wx"
  })
  yield* fs.writeFileString(path.join(directory, "index.html"), starter, { flag: "wx" })
})

const starter = `<!doctype html>
<meta charset="utf-8">
<style>
  body { margin: 0; overflow: hidden; background: #182444 }
  canvas { width: 100vw; height: 100vh }
</style>
<canvas width="1600" height="900"></canvas>
<script type="module">
  import { wallpaper } from "@envoyos/wallpaper"

  const sky = document.querySelector("canvas").getContext("2d")
  let time = 0

  function paint() {
    const { glow, stars, sky: color } = wallpaper.settings
    const x = 810 + 470 * Math.sin(time / 18000)
    const light = sky.createRadialGradient(x, 670, 45, x, 670, 820)
    light.addColorStop(0, "#ffc986")
    light.addColorStop(glow / 150, wallpaper.theme === "dark" ? "#764c9c" : "#d47897")
    light.addColorStop(1, color)
    sky.fillStyle = light
    sky.fillRect(0, 0, 1600, 900)
    sky.fillStyle = "#ffeabd"
    sky.beginPath()
    sky.arc(x, 640, 74, 0, Math.PI * 2)
    sky.fill()
    if (stars) for (let i = 1; i < 190; i++) {
      sky.globalAlpha = 0.52 + Math.sin(time / 1200 + i) * 0.38
      sky.fillRect(i * 701 % 1600, i * i * 13 % 480, i % 4, i % 4)
    }
    sky.globalAlpha = 1
    sky.fillStyle = color
    for (let i = 0; i < 1600; i++) {
      const wave = Math.sin(i / 43 + time / 2000) * 6
      sky.fillRect(i, 690 + 65 * Math.sin(i / 280) + wave, 1, 300)
    }
  }

  function draw(now) {
    time = now
    paint()
    requestAnimationFrame(draw)
  }

  wallpaper.onSettingsChange(paint)
  wallpaper.onThemeChange(paint)
  draw(0)
</script>
`
