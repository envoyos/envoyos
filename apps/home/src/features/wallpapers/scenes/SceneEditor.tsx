/**
 * An editable draft stays in memory until Home receives the scene, poster and referenced artwork.
 * @stability unstable
 * @since 0.0.1
 */
import { imagePath } from "@envoyos/protocol/Wallpaper"
import { maxBytes } from "@envoyos/protocol/WallpaperArchive"
import type { Scene } from "@envoyos/protocol/WallpaperScene"
import { Button } from "@envoyos/ui/button"
import { FileInput } from "@envoyos/ui/file-input"
import { useFormat } from "@envoyos/ui/format-provider"
import { IconButton } from "@envoyos/ui/icon-button"
import { ChevronDownIcon, ImageIcon, PaletteIcon, PauseIcon, PlayIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { useTheme } from "@envoyos/ui/theme"
import { useRef, useState } from "react"

import { LayerControls, SceneControls } from "./Controls.tsx"
import { Placement } from "./Placement.tsx"
import { frame, type Layer, Presets, sunrise } from "./Presets.tsx"
import { ScenePlayer } from "./ScenePlayer.tsx"

interface Props {
  initial?: { name: string; scene: Scene; files: ReadonlyMap<string, Blob> }
  save: (name: string, scene: Scene, files: ReadonlyMap<string, Blob>, poster: Blob) => void
  cancel: () => void
  busy: boolean
}

function artwork(layers: ReadonlyArray<Layer>, files: ReadonlyMap<string, Blob>) {
  const images = new Map<string, Blob>()

  for (const layer of layers) {
    if (layer.kind !== "image") continue

    const file = files.get(layer.source)

    if (file) images.set(layer.source, file)
  }

  return images
}

/** @internal */
export function SceneEditor({ initial, save, cancel, busy }: Props) {
  const { resolved } = useTheme()
  const format = useFormat()
  const input = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(initial?.name ?? "Afterglow")
  const [scene, setScene] = useState(initial?.scene ?? sunrise)
  const [files, setFiles] = useState(() => artwork(scene.layers, initial?.files ?? new Map()))
  const [selected, select] = useState(scene.layers.length - 1)
  const [paused, pause] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [canvas, setCanvas] = useState<HTMLCanvasElement>()
  const [error, setError] = useState("")
  const [encoding, setEncoding] = useState(false)
  const [palette, setPalette] = useState(false)
  const limit = scene.layers.length === 16
  const saving = busy || encoding

  function change(layers: ReadonlyArray<Layer>, index: number) {
    if (layers.length < scene.layers.length) {
      const remaining = artwork(layers, files)

      if (remaining.size !== files.size) {
        setCanvas(undefined)
        setFiles(remaining)
        setError("")
      }
    }

    select(index)
    setScene({ ...scene, layers })
  }

  function add(layer: Layer) {
    if (limit) return

    const layers = [...scene.layers]
    const index = layer.kind === "image" || layer.kind === "hills"
      ? layers.findLastIndex((item) => item.kind === "image" || item.kind === "hills") + 1
      : layers.length

    layers.splice(index, 0, layer)
    change(layers, index)
    setPlacing(false)
    setPalette(false)
  }

  function upload(file: File | undefined) {
    if (!file || limit) return
    if (!imagePath.test(file.name)) {
      setError("Choose a PNG, JPEG, WebP or AVIF image.")
      return
    }

    const used = [...files.values()].reduce((bytes, image) => bytes + image.size, 0)

    const artworkBytes = maxBytes - 1024 * 1024

    if (used + file.size > artworkBytes) {
      setError("Keep scene artwork under " + format.bytes(artworkBytes) + " to leave space for the poster.")
      return
    }

    const source = "layers/" + crypto.randomUUID() + file.name.slice(file.name.lastIndexOf(".")).toLowerCase()

    setError("")
    setCanvas(undefined)
    setFiles(new Map(files).set(source, file))
    add({ ...frame, kind: "image", speed: 0, source })
  }

  function persist() {
    if (!canvas || saving || !name.trim()) return

    setEncoding(true)
    canvas.toBlob(
      (blob) => {
        setEncoding(false)

        if (!blob) {
          setError("Home could not create a poster. Try again.")
          return
        }

        save(name.trim(), scene, files, blob)
      },
      "image/webp",
      0.9
    )
  }

  return (
    <div className="h-full [container-type:size]">
      <div className="flex h-full flex-col">
        <div className="flex shrink-0 items-center gap-2 border-b border-hairline px-3 py-2">
          <Input
            aria-label="Scene name"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            maxLength={96}
            className="max-w-60"
            placeholder="Scene name"
          />
          <Button variant="ghost" className="ml-auto" disabled={saving} onClick={cancel}>Cancel</Button>
          <Button onClick={persist} disabled={saving || !name.trim() || !canvas}>
            {saving ? "Saving…" : "Save scene"}
          </Button>
        </div>
        {error && <p className="bg-danger-tint px-4 py-2 text-xs text-danger-fg" role="alert">{error}</p>}
        <div className="min-h-0 flex-1 overflow-auto @min-[700px]:grid @min-[700px]:grid-cols-[minmax(0,1fr)_17rem] @min-[700px]:grid-rows-[minmax(0,1fr)_auto]">
          <div className="relative flex min-h-0 flex-col bg-bg px-4 py-3 @max-[700px]:sticky @max-[700px]:top-0 @max-[700px]:z-10">
            <div className="mb-3 flex items-center gap-2 text-xs font-medium">
              Preview
              <span className="font-normal text-fg-muted">16:9</span>
              <IconButton aria-label={paused ? "Play preview" : "Pause preview"} onClick={() => pause(!paused)}>
                {paused ? <PlayIcon size={15} /> : <PauseIcon size={15} />}
              </IconButton>
              <FileInput
                className="hidden"
                ref={input}
                aria-label="Artwork file"
                accept="image/png,image/jpeg,image/webp,image/avif"
                onChange={(event) => {
                  upload(event.target.files?.[0])
                  event.target.value = ""
                }}
              />
              <Button
                className="ml-auto"
                size="sm"
                variant="secondary"
                onClick={() => input.current?.click()}
                disabled={limit}
              >
                <ImageIcon />Add artwork
              </Button>
            </div>
            <div className="mx-auto grid min-h-0 w-full flex-1 place-items-center @max-[700px]:max-w-[68cqh] @min-[700px]:[container-type:size]">
              <div className="relative aspect-video w-full max-w-[177cqh] rounded-lg shadow-md">
                <div className="absolute inset-0 overflow-hidden rounded-lg">
                  <ScenePlayer
                    scene={scene}
                    files={files}
                    paused={paused}
                    speed={1}
                    fps={30}
                    dark={resolved === "dark"}
                    onReady={setCanvas}
                    onError={() => {
                      setCanvas(undefined)
                      setError("Home could not draw this scene. Remove the unreadable artwork and try again.")
                    }}
                  />
                </div>
                {placing && (
                  <Placement
                    layer={scene.layers[selected]!}
                    set={(next) => change(scene.layers.with(selected, next), selected)}
                  />
                )}
              </div>
            </div>
          </div>
          <div className="border-t border-hairline bg-bg px-4 py-3">
            <h3 className="mb-2 text-xs font-medium">{limit ? "Remove a layer to add another" : "Add a layer"}</h3>
            <Presets add={add} disabled={limit} />
          </div>
          <div className="border-hairline @max-[700px]:border-t @min-[700px]:col-start-2 @min-[700px]:row-start-1 @min-[700px]:row-span-2 @min-[700px]:overflow-auto @min-[700px]:border-l">
            <LayerControls
              scene={scene}
              selected={selected}
              change={change}
              placing={placing}
              setPlacing={setPlacing}
            />
            <div className="border-t border-hairline">
              <Button
                variant="unstyled"
                size="custom"
                className="flex w-full items-center gap-2 px-4 py-3 text-left text-xs font-medium hover:bg-hover"
                aria-label="Scene colors"
                aria-expanded={palette}
                onClick={() => setPalette(!palette)}
              >
                <PaletteIcon size={15} />Scene colors
                <span className="ml-auto font-normal capitalize text-fg-muted">{scene.lighting}</span>
                <ChevronDownIcon size={14} className={palette ? "rotate-180" : ""} />
              </Button>
              {palette && <SceneControls scene={scene} set={setScene} />}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
