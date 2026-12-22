/**
 * Sheet example: a small and a large side sheet.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from "@envoyos/ui/sheet"

// sm is 320px wide and lg is 540px. md, the default, sits between them.
const WIDTHS = [
  { size: "sm", label: "Small" },
  { size: "lg", label: "Large" }
] as const

const DETAILS = [
  ["Owner", "Ana Silva"],
  ["Members", "6"],
  ["Created", "March 2, 2026"]
] as const

/**
 * A small and a large side sheet.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Widths() {
  return (
    <div className="flex flex-wrap justify-center gap-3">
      {WIDTHS.map((width) => (
        <Sheet key={width.size}>
          <SheetTrigger variant="outline">{width.label}</SheetTrigger>
          <SheetContent size={width.size}>
            <SheetHeader>
              <SheetTitle>Website</SheetTitle>
              <SheetDescription>
                Marketing site, docs and the changelog, with a staging copy for every pull request.
              </SheetDescription>
            </SheetHeader>
            <SheetBody>
              <dl className="flex flex-col gap-3 text-sm">
                {DETAILS.map(([key, value]) => (
                  <div key={key} className="flex items-center justify-between gap-4">
                    <dt className="text-fg-muted">{key}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </SheetBody>
            <SheetFooter>
              <SheetClose>Close</SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ))}
    </div>
  )
}
