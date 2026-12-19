import alpine from "../../../wallpapers/alpine.webp"
import gargantua from "../../../wallpapers/gargantua.webp"
import crossing from "../../../wallpapers/kamakura.webp"
import space from "../../../wallpapers/space.webp"

/** @internal */
export interface Wallpaper {
  id?: string
  name: string
  thumbnail: string
  focus?: number
  layers: ReadonlyArray<string>
}

/** @internal */
export const gallery = [
  {
    id: "alpine",
    name: "Alpine glow",
    thumbnail: alpine,
    focus: 83,
    layers: ["Waterfall", "Stream", "Paragliders", "Flag", "Cows", "Birds", "Breeze", "Butterflies", "Smoke"]
  },
  {
    id: "garden",
    name: "Kamakura crossing",
    thumbnail: crossing,
    focus: 70,
    layers: ["Train", "Traffic", "Boats", "Birds", "Breeze", "Sunlight"]
  },
  {
    id: "orbit",
    name: "Orbital Dawn",
    thumbnail: space,
    focus: 62,
    layers: ["Orbit", "Sunrise", "Clouds", "Lightning", "Starlight"]
  },
  {
    id: "horizon",
    name: "Gargantua",
    thumbnail: gargantua,
    focus: 87.7,
    layers: ["Disk", "Stars", "Glow", "Moon"]
  }
] as const satisfies ReadonlyArray<Wallpaper>

/** @internal */
export function migrateScene(name: string) {
  if (name === "Far orbit") return gallery[2].name
  if (name === "Event horizon") return gallery[3].name

  return name === "Moss garden" || name === "Kyoto crossing" ? gallery[1].name : name
}
