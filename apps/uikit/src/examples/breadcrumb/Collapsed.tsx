/**
 * Breadcrumb example: middle levels collapsed into a menu behind an ellipsis.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@envoyos/ui/breadcrumb"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@envoyos/ui/dropdown-menu"
import { FolderIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const HIDDEN_LEVELS = ["Acme Inc.", "Finance", "2026"] as const

/**
 * Middle levels collapsed into a menu behind an ellipsis.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Collapsed() {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink href="#collapsed">Projects</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <DropdownMenu onAction={(level) => toast(`Opened ${level}`)}>
            <DropdownMenuTrigger bare className="rounded-xs hover:bg-hover" aria-label="Show 3 hidden levels">
              <BreadcrumbEllipsis />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {HIDDEN_LEVELS.map((level) => (
                <DropdownMenuItem key={level} value={level} icon={<FolderIcon aria-hidden="true" />}>
                  {level}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink href="#collapsed">Invoices</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>INV-1042</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}
