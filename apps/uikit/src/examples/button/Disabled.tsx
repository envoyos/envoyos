/**
 * Button example: disabled buttons, and one that stays focusable so its tooltip can say why.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"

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
 * Disabled buttons, and one that stays focusable so its tooltip can say why.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Disabled() {
  return (
    <>
      {VARIANTS.map((variant) => (
        <Button key={variant} variant={variant} disabled>
          {variant}
        </Button>
      ))}
      <Tooltip>
        <TooltipTrigger render={<Button disabled focusableWhenDisabled />}>Deploy</TooltipTrigger>
        <TooltipContent>Add a title to deploy</TooltipContent>
      </Tooltip>
    </>
  )
}
