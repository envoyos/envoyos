/**
 * Select example: the small, medium and large triggers.
 * @stability unstable
 * @since 0.0.1
 */
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"

const SIZES = [
  { size: "sm", label: "Small, 24px" },
  { size: "md", label: "Medium, 30px" },
  { size: "lg", label: "Large, 44px" }
] as const

const TYPES = ["Document", "Spreadsheet", "Presentation"] as const

/**
 * The small, medium and large triggers.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sizes() {
  return (
    <div className="grid grid-cols-[auto_auto] items-center gap-x-4 gap-y-4">
      {SIZES.map(({ size, label }) => (
        <div key={size} className="contents">
          <span className="text-[13px] text-fg-muted">{label}</span>
          <Select defaultValue="Document">
            <SelectTrigger aria-label={`Item type, ${label}`} size={size} className="w-64" />
            <SelectContent>
              {TYPES.map((type) => (
                <SelectItem key={type} value={type} label={type}>
                  {type}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ))}
    </div>
  )
}
