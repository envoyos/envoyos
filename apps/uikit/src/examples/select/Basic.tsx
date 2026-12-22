/**
 * Select example: pick an item type, with a labeled trigger and a disabled option.
 * @stability unstable
 * @since 0.0.1
 */
import { Badge } from "@envoyos/ui/badge"
import { FileTextIcon, ImageIcon, PresentationIcon, SquareKanbanIcon, TableIcon } from "@envoyos/ui/icons"
import { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger } from "@envoyos/ui/select"

const ICON_CLASS = "size-5 text-fg-muted"

/**
 * Pick an item type, with a labeled trigger and a disabled option.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Basic() {
  return (
    <div className="w-64">
      <Select defaultValue="document">
        <SelectLabel>Item type</SelectLabel>
        <SelectTrigger />
        <SelectContent>
          <SelectItem
            value="document"
            label="Document"
            icon={<FileTextIcon aria-hidden="true" className={ICON_CLASS} />}
          >
            Document
          </SelectItem>
          <SelectItem
            value="spreadsheet"
            label="Spreadsheet"
            icon={<TableIcon aria-hidden="true" className={ICON_CLASS} />}
          >
            Spreadsheet
          </SelectItem>
          <SelectItem
            value="presentation"
            label="Presentation"
            icon={<PresentationIcon aria-hidden="true" className={ICON_CLASS} />}
          >
            Presentation
          </SelectItem>
          <SelectItem value="image" label="Image" icon={<ImageIcon aria-hidden="true" className={ICON_CLASS} />}>
            Image
          </SelectItem>
          <SelectItem
            value="whiteboard"
            label="Whiteboard"
            icon={<SquareKanbanIcon aria-hidden="true" className={ICON_CLASS} />}
            disabled
          >
            Whiteboard
            <Badge size="sm" className="ms-2 align-middle">
              Soon
            </Badge>
          </SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}
