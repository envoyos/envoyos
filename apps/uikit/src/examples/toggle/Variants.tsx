/**
 * Toggle example: every variant, pressed.
 * @stability unstable
 * @since 0.0.1
 */
import { HeartIcon, PinIcon, StarIcon } from "@envoyos/ui/icons"
import { Toggle, ToggleIcon } from "@envoyos/ui/toggle"

const CAPTION = "font-mono text-[11px] text-fg-subtle"

/**
 * Every variant, pressed.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Variants() {
  return (
    <div className="flex flex-wrap items-end justify-center gap-6">
      <div className="flex flex-col items-center gap-3">
        <Toggle defaultPressed>
          <ToggleIcon>
            <StarIcon aria-hidden="true" />
          </ToggleIcon>
          Favorite
        </Toggle>
        <span className={CAPTION}>ghost</span>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Toggle variant="outline" defaultPressed>
          <ToggleIcon>
            <PinIcon aria-hidden="true" />
          </ToggleIcon>
          Pinned
        </Toggle>
        <span className={CAPTION}>outline</span>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Toggle variant="solid" defaultPressed>
          Live only
        </Toggle>
        <span className={CAPTION}>solid</span>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Toggle variant="fill" tone="danger" defaultPressed>
          <ToggleIcon>
            <HeartIcon aria-hidden="true" />
          </ToggleIcon>
          Liked
        </Toggle>
        <span className={CAPTION}>fill</span>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Toggle disabled>Locked</Toggle>
        <span className={CAPTION}>disabled</span>
      </div>
    </div>
  )
}
