/**
 * The device's bundled wallpaper behind the sign-in screen.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { AsyncResult, Atom } from "effect/reactivity"

import { Landscape } from "../../home/components/Wallpaper.tsx"
import { defaultScene, signInScene } from "../../home/model/gallery.ts"
import { packStorage } from "../../wallpapers/model/packCatalog.ts"

const devicePack = Atom.family((id: string) => Atom.make(packStorage(false).get(id)))

const previewPack = Atom.family((id: string) => Atom.make(packStorage(true).get(id)))

/** @internal */
export function SignInWallpaper({ preview }: { preview: boolean }) {
  const selected = signInScene(preview)
  const pack = useAtomValue((preview ? previewPack : devicePack)(selected.id))

  if (selected.id === "still") return <Wallpaper scene={selected} />
  if (AsyncResult.isInitial(pack)) return null

  const item = AsyncResult.isSuccess(pack) ? pack.value : undefined

  return <Wallpaper scene={item ? { ...selected, files: item.files } : defaultScene} />
}

function Wallpaper({ scene }: { scene: Parameters<typeof Landscape>[0]["scene"] }) {
  return <Landscape scene={scene} fit="Fill" paused={false} speed={75} muted="" />
}
