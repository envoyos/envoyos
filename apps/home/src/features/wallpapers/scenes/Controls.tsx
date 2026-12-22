/**
 * Placement, motion and grading controls for the selected layer and scene.
 * @stability unstable
 * @since 0.0.1
 */
import type { Scene } from "@envoyos/protocol/WallpaperScene"
import { Button } from "@envoyos/ui/button"
import { ColorPicker } from "@envoyos/ui/color-picker"
import { IconButton } from "@envoyos/ui/icon-button"
import { ArrowUpIcon, CropIcon, EyeIcon, EyeOffIcon, Trash2Icon } from "@envoyos/ui/icons"
import { Slider } from "@envoyos/ui/slider"
import { useLayoutEffect, useRef } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { labels, type Layer } from "./Presets.tsx"

interface RangeProps {
  label: string
  value: number
  set: (next: number) => void
  min?: number
  max?: number
}

function Range({ label, value, set, min = 0, max = 100 }: RangeProps) {
  return (
    <div className="grid grid-cols-[64px_minmax(0,1fr)_38px] items-center gap-3.5 text-xs">
      {label}
      <Slider
        thumbLabels={[label]}
        value={value}
        min={min}
        max={Math.max(min + 1, max)}
        disabled={min === max}
        step={1}
        onValueChange={(n) => set(Number(n))}
      />
      <span className="text-right text-fg-muted tabular-nums">{value}%</span>
    </div>
  )
}

function Color({ label, value, set }: { label: string; value: string; set: (color: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      {label}
      <span className="flex items-center gap-2 font-mono uppercase text-fg-muted">
        {value}
        <ColorPicker aria-label={label} value={value} onValueChange={set} className="pointer-coarse:size-11" />
      </span>
    </div>
  )
}

/** @internal */
export function SceneControls({ scene, set }: { scene: Scene; set: (next: Scene) => void }) {
  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-2 text-xs">
        Lighting
        <Choice<Scene["lighting"]>
          label="Lighting"
          className="w-44"
          value={scene.lighting}
          onValueChange={(lighting) => set({ ...scene, lighting })}
          options={[
            { value: "day", label: "Day" },
            { value: "night", label: "Night" },
            { value: "clock", label: "Local time" },
            { value: "theme", label: "Home theme" },
            { value: "cycle", label: "90-second cycle" }
          ]}
        />
      </div>
      <Color label="Background" value={scene.background} set={(background) => set({ ...scene, background })} />
      <Color label="Color tint" value={scene.tint} set={(tint) => set({ ...scene, tint })} />
      <Range label="Strength" value={scene.strength} set={(strength) => set({ ...scene, strength })} />
    </div>
  )
}

interface LayersProps {
  scene: Scene
  selected: number
  change: (layers: ReadonlyArray<Layer>, index: number) => void
  placing: boolean
  setPlacing: (placing: boolean) => void
}

/** @internal */
export function LayerControls({ scene, selected, change, placing, setPlacing }: LayersProps) {
  const { layers } = scene
  const layer = layers[selected]!
  const stack = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const list = stack.current
    const active = list?.querySelector<HTMLElement>("[data-selected=\"true\"]")

    if (!list || !active) return

    const bottom = active.offsetTop + active.offsetHeight

    if (active.offsetTop < list.scrollTop) list.scrollTop = active.offsetTop
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
  }, [selected, layers.length])

  function move(delta: number) {
    const next = [...layers]

    next.splice(selected, 1)
    next.splice(selected + delta, 0, layer)
    change(next, selected + delta)
  }

  function patch(fields: Partial<Omit<Layer, "kind">>) {
    change(layers.with(selected, { ...layer, ...fields }), selected)
  }

  return (
    <section>
      <div className="flex items-center gap-1 px-3 py-2">
        <h3 className="mr-auto text-xs font-medium">
          Layers <span className="ml-1 text-fg-muted">{layers.length}/16</span>
        </h3>
        <IconButton aria-label="Move layer up" disabled={selected === layers.length - 1} onClick={() => move(1)}>
          <ArrowUpIcon size={15} />
        </IconButton>
        <IconButton aria-label="Move layer down" disabled={selected === 0} onClick={() => move(-1)}>
          <ArrowUpIcon size={15} className="rotate-180" />
        </IconButton>
        <IconButton
          aria-label="Delete layer"
          disabled={layers.length === 1}
          onClick={() => change(layers.filter((_, i) => i !== selected), Math.max(0, selected - 1))}
        >
          <Trash2Icon size={15} />
        </IconButton>
      </div>
      <div ref={stack} className="relative max-h-44 space-y-0.5 overflow-auto overscroll-contain px-2 pb-2">
        {layers.map((item, i) => {
          const { title, Icon } = labels[item.kind]

          return (
            <div
              key={i}
              data-selected={selected === i}
              className="flex items-center gap-1 rounded-lg pr-1 data-[selected=true]:bg-selected hover:bg-hover"
            >
              <Button
                variant="unstyled"
                size="custom"
                aria-pressed={selected === i}
                onClick={() => change(layers, i)}
                className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-xs aria-pressed:text-ink aria-pressed:font-medium"
              >
                <Icon size={15} className={selected === i ? "text-accent" : "text-fg-muted"} />
                <span className={item.visible ? "" : "text-fg-muted"}>{title}</span>
                <span className="ml-auto text-fg-muted tabular-nums">{item.opacity}%</span>
              </Button>
              <IconButton
                aria-label={(item.visible ? "Hide " : "Show ") + title}
                onClick={() => change(layers.with(i, { ...item, visible: !item.visible }), i)}
              >
                {item.visible ? <EyeIcon size={15} /> : <EyeOffIcon size={15} />}
              </IconButton>
            </div>
          )
        }).reverse()}
      </div>
      <div className="space-y-2 border-t border-hairline p-4">
        <div className="flex items-center justify-between gap-2 pb-1">
          <h3 className="font-medium">{labels[layer.kind].title}</h3>
          <Button
            size="sm"
            variant={placing ? "primary" : "secondary"}
            aria-pressed={placing}
            onClick={() => setPlacing(!placing)}
          >
            <CropIcon />
            {placing ? "Done" : "Place layer"}
          </Button>
        </div>
        {placing && (
          <div className="mb-4 space-y-2 border-b border-hairline pb-3">
            <div className="flex items-center justify-between gap-3 text-xs">
              Mask
              <Choice<Layer["mask"]>
                label="Mask"
                className="w-36"
                value={layer.mask}
                onValueChange={(mask) => patch({ mask })}
                options={[{ value: "rectangle", label: "Rectangle" }, { value: "ellipse", label: "Ellipse" }]}
              />
            </div>
            <Range label="Left" value={layer.x} max={100 - layer.width} set={(x) => patch({ x })} />
            <Range label="Top" value={layer.y} max={100 - layer.height} set={(y) => patch({ y })} />
            <Range label="Width" value={layer.width} min={1} max={100 - layer.x} set={(width) => patch({ width })} />
            <Range
              label="Height"
              value={layer.height}
              min={1}
              max={100 - layer.y}
              set={(height) => patch({ height })}
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => patch({ x: 0, y: 0, width: 100, height: 100, mask: "rectangle" })}
            >
              Fill frame
            </Button>
          </div>
        )}
        {layer.kind !== "image" && <Color label="Color" value={layer.color} set={(color) => patch({ color })} />}
        <Range label="Opacity" value={layer.opacity} set={(opacity) => patch({ opacity })} />
        {layer.kind !== "hills" && (
          <Range
            label={layer.kind === "image" ? "Pan speed" : "Speed"}
            value={layer.speed}
            max={200}
            set={(speed) => patch({ speed })}
          />
        )}
        {layer.kind !== "water" && <Range label="Parallax" value={layer.depth} set={(depth) => patch({ depth })} />}
        {layer.kind === "water" && (
          <p className="text-xs text-fg-muted">
            Water reflects the layers below it. Move its top edge to set the shoreline.
          </p>
        )}
      </div>
    </section>
  )
}
