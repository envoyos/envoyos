import { useCallback, useState } from "react"

import { AspectRatio } from "@envoyos/tide-ui/aspect-ratio"
import { Badge } from "@envoyos/tide-ui/badge"
import { ImageIcon, PauseIcon, PlayIcon } from "lucide-react"

import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import { avatar } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Aspect ratio",
  group: "Layout",
  order: 3,
  lead: "Holds media to a ratio so layout never shifts."
}

function Video() {
  const [playing, setPlaying] = useState(false)
  const toggle = useCallback(() => setPlaying((value) => !value), [])
  return (
    <AspectRatio ratio={16 / 9} className="rounded-xl">
      <div className="relative grid place-items-center rounded-xl bg-[linear-gradient(135deg,#1e1b4b,#0b5db3)] text-white">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause" : "Play"}
          className="grid size-12 place-items-center rounded-full bg-white/20 backdrop-blur-md transition-[background-color,scale] hover:bg-white/30 active:scale-95 focus-ring"
        >
          {playing
            ? <PauseIcon aria-hidden="true" className="size-5" />
            : <PlayIcon aria-hidden="true" className="size-5" />}
        </button>
        <Badge tone="glass" size="sm" dot={playing ? "pulse" : false} className="absolute right-3 bottom-3">
          {playing ? "Playing" : "4:12"}
        </Badge>
      </div>
    </AspectRatio>
  )
}

const PROPS = [
  { name: "ratio", type: "number", default: "1", description: "Width over height, like 16 / 9." }
] as const

export default function AspectRatioPage() {
  return (
    <>
      <Section title="Ratios">
        <Preview
          height="lg"
          code={`<AspectRatio ratio={1}><img src={url} alt="shadcn" /></AspectRatio>\n<AspectRatio ratio={16 / 9}><video … /></AspectRatio>`}
        >
          <div className="grid w-full grid-cols-1 items-end gap-6 sm:grid-cols-3">
            <Specimen label="1 / 1, avatar" className="w-full *:first:w-full">
              <AspectRatio ratio={1} className="rounded-xl">
                <img src={avatar("shadcn")} alt="shadcn" className="rounded-xl object-cover" />
              </AspectRatio>
            </Specimen>
            <Specimen label="4 / 3, photo" className="w-full *:first:w-full">
              <AspectRatio ratio={4 / 3} className="rounded-xl">
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl bg-accent-100 text-accent-700">
                  <ImageIcon aria-hidden="true" className="size-6" />
                  <span className="text-sm font-medium">launch-photo.jpg</span>
                </div>
              </AspectRatio>
            </Specimen>
            <Specimen label="16 / 9, video" className="w-full *:first:w-full">
              <Video />
            </Specimen>
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
