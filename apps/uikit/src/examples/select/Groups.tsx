/**
 * Select example: options in labeled groups with a separator.
 * @stability unstable
 * @since 0.0.1
 */
import {
  FileTextIcon,
  HardDriveIcon,
  ImageIcon,
  LinkIcon,
  PresentationIcon,
  TableIcon,
  UploadIcon
} from "@envoyos/ui/icons"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectSeparator,
  SelectTrigger
} from "@envoyos/ui/select"

const CREATE = [
  { value: "document", label: "Document", icon: <FileTextIcon aria-hidden="true" className="size-5 text-fg-muted" /> },
  {
    value: "spreadsheet",
    label: "Spreadsheet",
    icon: <TableIcon aria-hidden="true" className="size-5 text-fg-muted" />
  },
  {
    value: "presentation",
    label: "Presentation",
    icon: <PresentationIcon aria-hidden="true" className="size-5 text-fg-muted" />
  },
  { value: "image", label: "Image", icon: <ImageIcon aria-hidden="true" className="size-5 text-fg-muted" /> }
] as const

const IMPORT = [
  { value: "upload", label: "Upload a file", icon: <UploadIcon aria-hidden="true" className="size-5 text-fg-muted" /> },
  { value: "link", label: "From a link", icon: <LinkIcon aria-hidden="true" className="size-5 text-fg-muted" /> },
  {
    value: "drive",
    label: "Connect a drive",
    icon: <HardDriveIcon aria-hidden="true" className="size-5 text-fg-muted" />
  }
] as const

/**
 * Options in labeled groups with a separator.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Groups() {
  return (
    <Select placeholder="Choose an item type">
      <SelectTrigger aria-label="Item type" className="w-64" />
      <SelectContent>
        <SelectGroup>
          <SelectGroupLabel>Create</SelectGroupLabel>
          {CREATE.map((option) => (
            <SelectItem key={option.value} value={option.value} label={option.label} icon={option.icon}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
        <SelectSeparator />
        <SelectGroup>
          <SelectGroupLabel>Import</SelectGroupLabel>
          {IMPORT.map((option) => (
            <SelectItem key={option.value} value={option.value} label={option.label} icon={option.icon}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
