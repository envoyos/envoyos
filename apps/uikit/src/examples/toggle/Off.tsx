/**
 * Toggle example: every variant, not pressed.
 * @stability unstable
 * @since 0.0.1
 */
import { HeartIcon, PinIcon, StarIcon } from "@envoyos/ui/icons"
import { Toggle, ToggleIcon } from "@envoyos/ui/toggle"

const CAPTION = "font-mono text-[11px] text-fg-subtle"

/**
 * Every variant, not pressed.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Off() {
  return (
    <div className="flex flex-wrap items-end justify-center gap-6">
      <div className="flex flex-col items-center gap-3">
        <Toggle>
          <ToggleIcon>
            <StarIcon aria-hidden="true" />
          </ToggleIcon>
          Favorite
        </Toggle>
        <span className={CAPTION}>ghost</span>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Toggle variant="outline">
          <ToggleIcon>
            <PinIcon aria-hidden="true" />
          </ToggleIcon>
          Pinned
        </Toggle>
        <span className={CAPTION}>outline</span>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Toggle variant="solid">
          Live only
        </Toggle>
        <span className={CAPTION}>solid</span>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Toggle variant="fill" tone="danger">
          <ToggleIcon>
            <HeartIcon aria-hidden="true" />
          </ToggleIcon>
          Liked
        </Toggle>
        <span className={CAPTION}>fill</span>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Toggle variant="outline" disabled defaultPressed>
          Locked
        </Toggle>
        <span className={CAPTION}>disabled on</span>
      </div>
    </div>
  )
}
