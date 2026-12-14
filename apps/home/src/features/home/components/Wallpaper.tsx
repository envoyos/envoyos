import midnight from "../../../wallpapers/midnight.svg"
import { wallpapers } from "../model/appearance.ts"

/** @internal */
export function Wallpaper({ source, className }: { source: string; className: string }) {
  return (
    <>
      <img className={className} alt="" draggable={false} src={source} />
      {source === wallpapers.Silk && (
        <img alt="" draggable={false} className={className + " night-wall"} src={midnight} />
      )}
    </>
  )
}
