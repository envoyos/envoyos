/**
 * Breadcrumb example: a long level truncates so the trail stays on one line.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@envoyos/ui/breadcrumb"

/**
 * A long level truncates so the trail stays on one line.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function LongNames() {
  return (
    <Breadcrumb className="w-full max-w-[280px]">
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink href="#long-names">Projects</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink href="#long-names">
            Quarterly planning and roadmap review for the whole company
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>Notes from this week</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}
