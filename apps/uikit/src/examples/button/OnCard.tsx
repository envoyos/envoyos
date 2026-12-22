/**
 * Button example: every variant on a card surface.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Card } from "@envoyos/ui/card"

const VARIANTS = [
  "primary",
  "secondary",
  "soft",
  "outline",
  "ghost",
  "accent",
  "danger",
  "danger-soft",
  "link"
] as const

/**
 * Every variant on a card surface.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function OnCard() {
  return (
    <Card className="w-full flex-row flex-wrap items-center justify-center gap-3 p-5">
      {VARIANTS.map((variant) => (
        <Button key={variant} variant={variant}>
          {variant}
        </Button>
      ))}
    </Card>
  )
}
