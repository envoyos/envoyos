import type { ComponentType } from "react"
import alpine from "../../../wallpapers/alpine.webp"
import japan from "../../../wallpapers/japan.webp"
import space from "../../../wallpapers/space.webp"
import { Alpine } from "../scenes/Alpine.tsx"
import { Japan } from "../scenes/Japan.tsx"
import { Space } from "../scenes/Space.tsx"

/** @internal */
export interface Wallpaper {
  id?: string
  name: string
  thumbnail: string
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
    name: "Moss garden",
    thumbnail: japan,
    art: Japan,
    focus: 50,
    layers: ["Koi", "Ripples", "Waterfall", "Bamboo", "Leaves", "Sunlight"]
  },
  {
    id: "orbit",
    name: "Far orbit",
    thumbnail: space,
    art: Space,
    focus: 56,
    layers: ["Starlight", "Atmosphere", "Orbit", "Explorer", "Rings", "Meteors"]
  }
] as const satisfies ReadonlyArray<Wallpaper>

/** @internal */
export type SceneLayer = (typeof gallery)[number]["layers"][number]
