/**
 * Select example: placeholder, invalid and disabled triggers.
 * @stability unstable
 * @since 0.0.1
 */
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"

const TYPES = ["Document", "Spreadsheet", "Presentation", "Image"] as const

/**
 * Placeholder, invalid and disabled triggers.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function States() {
  return (
    <div className="flex flex-wrap items-start justify-center gap-6">
      <Select placeholder="Choose an item type">
        <SelectTrigger aria-label="Item type" className="w-56" />
        <SelectContent>
          {TYPES.map((type) => (
            <SelectItem key={type} value={type} label={type}>
              {type}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select placeholder="Choose an item type">
        <SelectTrigger aria-label="Item type, invalid" aria-invalid className="w-56" />
        <SelectContent>
          {TYPES.map((type) => (
            <SelectItem key={type} value={type} label={type}>
              {type}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select disabled defaultValue="Document">
        <SelectTrigger aria-label="Item type, disabled" className="w-56" />
        <SelectContent>
          <SelectItem value="Document" label="Document">
            Document
          </SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}
