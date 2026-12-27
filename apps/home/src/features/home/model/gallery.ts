/**
 * Bundled scenes and the public wallpaper choice for the sign-in screen.
 * @stability unstable
 * @since 0.0.1
 */
import lake from "../../../wallpapers/alpine-lake.webp"
import dusk from "../../../wallpapers/thumb/dusk.webp"
import gargantua from "../../../wallpapers/thumb/gargantua.webp"
import crossing from "../../../wallpapers/thumb/kamakura.webp"
import space from "../../../wallpapers/thumb/space.webp"

/** @internal */
export interface Wallpaper {
  files?: ReadonlyMap<string, Blob> | undefined
  version?: string | undefined
  // Saved choices name a wallpaper by this, never by its display name, so a rename keeps them.
  id: string
  name: string
  thumbnail: string
  focus?: number
  layers: ReadonlyArray<string>
}

/** @internal */
export const defaultScene = { id: "lake", name: "Alpine lake", thumbnail: lake, focus: 82, layers: [] } as const

/** @internal */
export const gallery = [
  defaultScene,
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
  { id: "still", name: "Dusk", thumbnail: dusk, layers: [] }
] as const satisfies ReadonlyArray<Wallpaper>

const signInKey = "home.signInScene"

/** @internal */
export function rememberScene(id: string, preview: boolean) {
  // Only a bundled ID may cross the sign-in boundary. Never store a photo or a package reference here.
  const scene = gallery.find((entry) => entry.id === id)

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

const posterKey = "home.wallpaper.poster"

/** @internal */
export interface Poster {
  readonly scene: Wallpaper
  readonly fit: string
}

/**
 * Remember the bundled scene the desktop painted, so the next visit paints its poster before the pack list loads.
 * A photo or library item clears it: like the sign-in scene, only a bundled ID stays on the device.
 * @internal
 */
export function rememberPoster(id: string, fit: string, preview: boolean) {
  const scene = gallery.find((entry) => entry.id === id)

  try {
    const storage = preview ? sessionStorage : localStorage

    if (scene) storage.setItem(posterKey, scene.id + " " + fit)
    else storage.removeItem(posterKey)
  } catch {
    // A browser can block storage. The desktop then waits for the pack list, as on a first visit.
  }
}

/** @internal */
export function lastPoster(preview: boolean): Poster | undefined {
  try {
    const [id, fit = "Fill"] = (preview ? sessionStorage : localStorage).getItem(posterKey)?.split(" ") ?? []
    const scene = gallery.find((entry) => entry.id === id)

    return scene && { scene, fit }
  } catch {
    return undefined
  }
}
