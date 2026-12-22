/**
 * Card example: the four card surfaces.
 * @stability unstable
 * @since 0.0.1
 */
import { Card, CardDescription, CardHeader, CardTitle } from "@envoyos/ui/card"
import { HardDriveIcon } from "@envoyos/ui/icons"

const VARIANTS = ["elevated", "outline", "flat", "field"] as const

/**
 * The four card surfaces.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Surfaces() {
  return (
    <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
      {VARIANTS.map((variant) => (
        <figure key={variant} className="m-0 flex flex-col items-center gap-3">
          <Card variant={variant} className="w-full">
            <CardHeader className="pb-5">
              <span className="flex items-center gap-2">
                <HardDriveIcon aria-hidden="true" className="size-4 text-icon" />
                <CardTitle>Storage</CardTitle>
              </span>
              <CardDescription>42 GB of 100 GB used</CardDescription>
            </CardHeader>
          </Card>
          <figcaption className="font-mono text-[11px] text-fg-subtle">{variant}</figcaption>
        </figure>
      ))}
    </div>
  )
}
