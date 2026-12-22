/**
 * Combobox example: item types grouped into what to create and what to import.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxField,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger
} from "@envoyos/ui/combobox"
import {
  FileTextIcon,
  HardDriveIcon,
  ImageIcon,
  LinkIcon,
  PresentationIcon,
  TableIcon,
  UploadIcon
} from "@envoyos/ui/icons"

const ICON = "size-5 text-fg-muted"

const CREATE = [
  { value: "document", label: "Document", icon: <FileTextIcon aria-hidden="true" className={ICON} /> },
  { value: "spreadsheet", label: "Spreadsheet", icon: <TableIcon aria-hidden="true" className={ICON} /> },
  { value: "presentation", label: "Presentation", icon: <PresentationIcon aria-hidden="true" className={ICON} /> },
  { value: "image", label: "Image", icon: <ImageIcon aria-hidden="true" className={ICON} /> }
]

const IMPORT = [
  { value: "upload", label: "Upload a file", icon: <UploadIcon aria-hidden="true" className={ICON} /> },
  { value: "link", label: "From a link", icon: <LinkIcon aria-hidden="true" className={ICON} /> },
  { value: "drive", label: "Connect a drive", icon: <HardDriveIcon aria-hidden="true" className={ICON} /> }
]

/**
 * Item types grouped into what to create and what to import.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Groups() {
  return (
    <div className="w-72">
      <Combobox>
        <ComboboxField>
          <ComboboxInput aria-label="Item type" placeholder="Item type" />
          <ComboboxTrigger />
        </ComboboxField>
        <ComboboxContent>
          <ComboboxEmpty>No item types match</ComboboxEmpty>
          <ComboboxList>
            <ComboboxGroup>
              <ComboboxGroupLabel>Create</ComboboxGroupLabel>
              {CREATE.map((type) => (
                <ComboboxItem key={type.value} value={type.value} label={type.label} icon={type.icon}>
                  {type.label}
                </ComboboxItem>
              ))}
            </ComboboxGroup>
            <ComboboxGroup>
              <ComboboxGroupLabel>Import</ComboboxGroupLabel>
              {IMPORT.map((type) => (
                <ComboboxItem key={type.value} value={type.value} label={type.label} icon={type.icon}>
                  {type.label}
                </ComboboxItem>
              ))}
            </ComboboxGroup>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  )
}
