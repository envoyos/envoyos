import type { ComponentType } from "react"
import alpine from "../../../wallpapers/alpine.webp"
import reference from "../../../wallpapers/horizon.png"
import horizon from "../../../wallpapers/horizon.webp"
import japan from "../../../wallpapers/kyoto.webp"
import space from "../../../wallpapers/space.webp"
import { Alpine } from "../scenes/Alpine.tsx"
import { Space } from "../scenes/Space.tsx"

/** @internal */
export interface Wallpaper {
  id?: string
  name: string
  thumbnail: string
  still?: string
  art?: ComponentType
  focus?: number
  layers: ReadonlyArray<string>
}

/** @internal */
export const gallery = [
  {
    id: "alpine",
    name: "Alpine glow",
    thumbnail: alpine,
    art: Alpine,
    focus: 96,
    layers: ["Smoke", "Birds", "Pines", "Reflections", "Hearth", "Sunset", "Trout"]
  },
  {
    id: "garden",
    name: "Kyoto crossing",
    thumbnail: japan,
    focus: 50,
    layers: ["Train", "Birds", "Sunlight"]
  },
  {
    id: "orbit",
    name: "Far orbit",
    thumbnail: space,
    art: Space,
    focus: 56,
    layers: ["Starlight", "Atmosphere", "Orbit", "Explorer", "Rings", "Meteors"]
  },
  {
    id: "horizon",
    name: "Event horizon",
    thumbnail: horizon,
    still: reference,
    focus: 87.7,
    layers: ["Disk", "Stars", "Glow"]
  }
] as const satisfies ReadonlyArray<Wallpaper>

/** @internal */
export type SceneLayer = (typeof gallery)[number]["layers"][number]
