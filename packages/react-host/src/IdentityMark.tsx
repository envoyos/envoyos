/**
 * Installation artwork for system surfaces.
 * @stability unstable
 * @since 0.0.1
 */
import { brandImageAt, installation as identity } from "@envoyos/react/Branding"

import { BrandMark } from "@envoyos/ui/logo"

/** @internal */
export { identity }

/**
 * Prefer the operator's logo, then the public owner picture and the bundled mark.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function IdentityMark(
  { app, size, fallback }: { app: string; size: number; fallback?: string | null | undefined }
) {
  const brand = identity?.apps[app]
  const src = brand?.logo ?? brand?.icon ?? fallback ?? brand?.logoDark
  if (!src) return <BrandMark size={size} />

  const dark = brand?.logoDark === src ? undefined : brand?.logoDark
  return (
    <span className="shrink-0">
      <img
        alt=""
        width={size}
        height={size}
        src={brandImageAt(src, 180)}
        className={dark ? "rounded-md object-contain dark:hidden" : "rounded-md object-contain"}
      />
      {dark && (
        <img
          alt=""
          width={size}
          height={size}
          src={brandImageAt(dark, 180)}
          className="hidden rounded-md object-contain dark:block"
        />
      )}
    </span>
  )
}
