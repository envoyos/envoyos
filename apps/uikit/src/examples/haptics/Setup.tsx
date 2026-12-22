/**
 * Haptics example: one provider at the root, and a button that plays a pattern beside a visible result.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { HapticsProvider, useHaptics } from "@envoyos/ui/haptics"
import { toast } from "@envoyos/ui/toast"

function SaveButton() {
  const haptic = useHaptics()

  // The toast is the result; the vibration only adds to it where the phone supports one.
  const save = () => {
    haptic("success")
    toast.success("Saved your changes")
  }

  return <Button onClick={save}>Save changes</Button>
}

/**
 * One provider at the root, and a button that plays a pattern beside a visible result.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Setup() {
  return (
    <HapticsProvider>
      <SaveButton />
    </HapticsProvider>
  )
}
