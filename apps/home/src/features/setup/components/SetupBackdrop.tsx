/**
 * The wallpaper behind the sign-in and the setup.
 * @stability unstable
 * @since 0.0.1
 */
import { lazy, Suspense } from "react"

// The wallpaper player is desktop code. The form renders first and the wallpaper paints when it arrives.
const SignInWallpaper = lazy(() =>
  import("../../account/components/SignInWallpaper.tsx").then((module) => ({ default: module.SignInWallpaper }))
)

/**
 * Fills the page behind its parent, which must be its own stacking context.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SetupBackdrop({ preview }: { readonly preview: boolean }) {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#14203a]" aria-hidden="true">
      <Suspense fallback={null}>
        <SignInWallpaper preview={preview} />
      </Suspense>
      <div className="absolute inset-0 bg-black/25" />
    </div>
  )
}
