/**
 * Bundled scenes and the public wallpaper choice for the sign-in screen.
 * @stability unstable
 * @since 0.0.1
 */
import dusk from "../../../wallpapers/thumb/dusk.webp"
import gargantua from "../../../wallpapers/thumb/gargantua.webp"
import crossing from "../../../wallpapers/thumb/kamakura.webp"
import space from "../../../wallpapers/thumb/space.webp"

/** @internal */
export interface Wallpaper {
  files?: ReadonlyMap<string, Blob> | undefined
  version?: string | undefined
  id?: string
  name: string
  thumbnail: string
  focus?: number
  layers: ReadonlyArray<string>
}

/** @internal */
export const defaultScene = { id: "still", name: "Dusk", thumbnail: dusk, layers: [] } as const

/** @internal */
export const gallery = [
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
  },
  defaultScene
] as const satisfies ReadonlyArray<Wallpaper>

const signInKey = "home.signInScene"

/** @internal */
export function rememberScene(name: string, preview: boolean) {
  // Only a bundled ID may cross the sign-in boundary. Never store a photo or a package reference here.
  const scene = gallery.find((entry) => entry.name === name)

  try {
    const storage = preview ? sessionStorage : localStorage

    if (scene) storage.setItem(signInKey, scene.id)
    else storage.removeItem(signInKey)
  } catch {
    // A browser can block storage. Sign-in still works with the installation default.
  }
}

/** @internal */
export function signInScene(preview: boolean) {
  try {
    const id = (preview ? sessionStorage : localStorage).getItem(signInKey)

    return gallery.find((scene) => scene.id === id) ?? defaultScene
  } catch {
    return defaultScene
  }
}

/** @internal */
export function migrateScene(name: string) {
  if (name === "Far orbit") return gallery[1].name
  if (name === "Event horizon") return gallery[2].name

  if (name === "Alpine glow" || name === "Alpine Reverie" || name === "Moss garden" || name === "Kyoto crossing") {
    return gallery[0].name
  }

  return name
}
