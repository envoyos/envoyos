/**
 * Button example: every text size, and a rounded extra-large button.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"

const SIZES = ["xs", "sm", "md", "lg", "xl"] as const

/**
 * Every text size, and a rounded extra-large button.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sizes() {
  const deploy = () => new Promise((resolve) => setTimeout(resolve, 1800))

  return (
    <>
      {SIZES.map((size) => (
        <Button key={size} size={size} onClick={deploy} pendingAnnouncement="Deploying">
          Deploy
        </Button>
      ))}
      <Button size="xl" shape="rounded">
        Get started
      </Button>
    </>
  )
}
