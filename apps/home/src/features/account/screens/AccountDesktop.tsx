import { Landscape } from "../../home/components/Wallpaper.tsx"
import { gallery } from "../../home/model/gallery.ts"
import { SignIn } from "./SignIn.tsx"

/** @internal */
export function AccountDesktop() {
  return (
    <div className="account-desktop relative isolate min-h-dvh">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#14203a]" aria-hidden="true">
        <Landscape scene={gallery[0]} fit="Fill" paused={false} speed={75} muted="" />
        <div className="absolute inset-0 bg-black/25" />
      </div>
      <SignIn />
    </div>
  )
}
