import type { ComponentType } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import {
  FileTextIcon,
  FolderIcon,
  HardDriveIcon,
  ImageIcon,
  LinkIcon,
  PresentationIcon,
  SquareKanbanIcon,
  TableIcon,
  UploadIcon
} from "lucide-react"

import { avatar, PROJECTS, TEAM } from "./samples/team.ts"

interface Option {
  readonly value: string
  readonly label: string
  readonly Icon: ComponentType<{ readonly className?: string }>
}

const CREATE: ReadonlyArray<Option> = [
  { value: "document", label: "Document", Icon: FileTextIcon },
  { value: "spreadsheet", label: "Spreadsheet", Icon: TableIcon },
  { value: "presentation", label: "Presentation", Icon: PresentationIcon },
  { value: "image", label: "Image", Icon: ImageIcon },
  { value: "whiteboard", label: "Whiteboard", Icon: SquareKanbanIcon }
]

const IMPORT: ReadonlyArray<Option> = [
  { value: "upload", label: "Upload a file", Icon: UploadIcon },
  { value: "link", label: "From a link", Icon: LinkIcon },
  { value: "drive", label: "Connect a drive", Icon: HardDriveIcon }
]

const withIcon = ({ value, label, Icon }: Option) => ({
  value,
  label,
  icon: <Icon className="size-5 text-fg-muted" />
})

/** Things you can create from scratch. */
export const CREATE_OPTIONS = CREATE.map(withIcon)

/** Ways to bring something in. */
export const IMPORT_OPTIONS = IMPORT.map(withIcon)

/** The person's photo; hidden because the item's label already names them. */
function Face({ name, username }: { readonly name: string; readonly username: string }) {
  return (
    <span aria-hidden="true" className="inline-flex">
      <Avatar name={name} src={avatar(username)} size="xs" />
    </span>
  )
}

export const PROJECT_OPTIONS = PROJECTS.map((project) => ({
  value: project.id,
  label: project.name,
  count: `${project.members} members`,
  icon: <FolderIcon className="size-5 text-fg-muted" />
}))

export const MEMBER_OPTIONS = TEAM.slice(0, 8).map((member) => ({
  value: member.username,
  label: member.name,
  email: member.email,
  icon: <Face name={member.name} username={member.username} />
}))

/** Departments a project can belong to. */
export const DEPARTMENTS = [
  "Design",
  "Engineering",
  "Marketing",
  "Product",
  "Support",
  "Sales",
  "Finance",
  "Operations",
  "Security",
  "Research",
  "Legal",
  "People"
] as const
