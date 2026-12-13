/**
 * Hand-drawn 20-unit interface glyphs. Each path inherits its control's ink.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

/**
 * SVG attributes with a shared width and height in CSS pixels.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export type IconProps = ComponentProps<"svg"> & { readonly size?: number | string }

function glyph(path: string, plane?: string) {
  return function Glyph({ size = 20, strokeWidth = 1.65, ...props }: IconProps) {
    return (
      <svg
        viewBox="0 0 20 20"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={strokeWidth}
        aria-hidden={props["aria-label"] ? undefined : true}
        {...props}
      >
        {plane && <path d={plane} stroke="none" fill="currentColor" opacity={0.28} />}
        <path d={path} />
      </svg>
    )
  }
}

/**
 * An icon component accepted by system controls.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export type SystemIcon = ReturnType<typeof glyph>

/**
 * Filled disclosure caret for collapsible navigation groups.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export function CaretRightIcon({ size = 12, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden={props["aria-label"] ? undefined : true}
      {...props}
    >
      <path d="M4 3.72a.55.55 0 0 1 .83-.47l3.7 2.28a.55.55 0 0 1 0 .94l-3.7 2.28A.55.55 0 0 1 4 8.28z" />
    </svg>
  )
}

/**
 * Activity glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ActivityIcon = /* @__PURE__ */ glyph("M2 10h4l2-7 4 14 2-7h4")

/**
 * Narrow a collection by field.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FilterLinesIcon = /* @__PURE__ */ glyph("M2.5 5h15M5.5 10h9M8.5 15h3")

/**
 * Centered text alignment.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const AlignCenterIcon = /* @__PURE__ */ glyph("M3 4h14M6 8h8M3 12h14M6 16h8")

/**
 * AlignLeft glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const AlignLeftIcon = /* @__PURE__ */ glyph("M3 4h14M3 8h9M3 12h14M3 16h9")

/**
 * AlignRight glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const AlignRightIcon = /* @__PURE__ */ glyph("M3 4h14M8 8h9M3 12h14M8 16h9")

/**
 * Archive glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Archive = /* @__PURE__ */ glyph("M2 3h16v4H2zM4 7v10h12V7M8 10h4")

/**
 * Archive glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ArchiveIcon = Archive

/**
 * ArrowDownAZ glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ArrowDownAZIcon = /* @__PURE__ */ glyph("M5 3v14m-3-3 3 3 3-3M11 8l2-5h1l2 5m-4-2h3m-4 5h5l-5 6h5")

/**
 * ArrowDownRight glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ArrowDownRightIcon = /* @__PURE__ */ glyph("M4 4l12 12M6 16h10V6")

/**
 * ArrowDownUp glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ArrowDownUpIcon = /* @__PURE__ */ glyph("M6 3v14m-4-4 4 4 4-4M14 17V3m-4 4 4-4 4 4")

/**
 * ArrowLeft glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ArrowLeftIcon = /* @__PURE__ */ glyph("M17 10H3m6-6-6 6 6 6")

/**
 * ArrowRight glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ArrowRightIcon = /* @__PURE__ */ glyph("M3 10h14m-6-6 6 6-6 6")

/**
 * ArrowUp glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ArrowUpIcon = /* @__PURE__ */ glyph("M10 17V3m-6 6 6-6 6 6")

/**
 * ArrowUpRight glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ArrowUpRight = /* @__PURE__ */ glyph("M4 16 16 4M5 4h11v11")

/**
 * ArrowUpRight glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ArrowUpRightIcon = ArrowUpRight

/**
 * AtSign glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const AtSignIcon = /* @__PURE__ */ glyph("M14 10a4 4 0 1 0-4 4q4 0 4-6v4c0 4 4 2 4-2a8 8 0 1 0-4 7")

/**
 * AudioLines glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const AudioLinesIcon = /* @__PURE__ */ glyph("M2 9v2m4-6v10m4-13v16m4-12v8m4-6v4")

/**
 * Banknote glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const BanknoteIcon = /* @__PURE__ */ glyph("M2 5h16v10H2zM5 10h.1M15 10h.1M12 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0")

/**
 * BarChart3 glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const BarChart3Icon = /* @__PURE__ */ glyph("M3 3v14h14M7 13V9m4 4V4m4 9V7")

/**
 * Bell glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const BellIcon = /* @__PURE__ */ glyph("M3 14h14l-1.8-3V8a5.2 5.2 0 0 0-10.4 0v3zM8 17q2 1.5 4 0")

/**
 * BellOff glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const BellOffIcon = /* @__PURE__ */ glyph("M2 2l16 16M5 6l-.5 5L3 14h11M8 17q2 1.5 4 0M8 3q7-1 7 6v1")

/**
 * Bold glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const BoldIcon = /* @__PURE__ */ glyph("M5 3h6a3.5 3.5 0 1 1 0 7H5m0-7v14h7a3.5 3.5 0 1 0 0-7H5")

/**
 * BookOpen glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const BookOpen = /* @__PURE__ */ glyph("M10 5Q7 2 2 3.5v12Q7 14 10 17Q13 14 18 15.5v-12Q13 2 10 5Zm0 0v12")

/**
 * BookOpen glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const BookOpenIcon = BookOpen

/**
 * Boxes glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Boxes = /* @__PURE__ */ glyph(
  "M10 2l5 2.5V9l3 1.5v5L13 18l-3-1.5L7 18l-5-2.5v-5L5 9V4.5L10 7l5-2.5M10 7v4.5L5 9m5 2.5L15 9M2 10.5 7 13v5m0-5 3-1.5 3 1.5v5m0-5 5-2.5"
)

/**
 * Building2 glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Building2Icon = /* @__PURE__ */ glyph("M2 17h16M4 17V6l8-3v14m0-9h4v9M7 9h1m-1 4h1")

/**
 * Building glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const BuildingIcon = /* @__PURE__ */ glyph("M4 18V2h12v16H4M8 6h.2m3.8 0h.2M8 10h.2m3.8 0h.2M9 18v-4h2v4")

/**
 * CalendarDays glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CalendarDaysIcon = /* @__PURE__ */ glyph(
  "M3 4h14v13H3zM3 8h14M7 2v3m6-3v3M7 11h.1m3 0h.1m3 0h.1M7 14h.1m3 0h.1"
)

/**
 * Calendar glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CalendarIcon = /* @__PURE__ */ glyph("M3 5q0-1 1-1h12q1 0 1 1v11q0 1-1 1H4q-1 0-1-1zM3 8h14M7 2v4m6-4v4")

/**
 * CalendarRange glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CalendarRangeIcon = /* @__PURE__ */ glyph("M3 4h14v13H3zM3 8h14M7 2v3m6-3v3M6 12h8")

/**
 * ChartLine glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ChartLineIcon = /* @__PURE__ */ glyph("M3 3v14h14M6 12l4-5 3 3 4-6")

/**
 * ChartSpline glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ChartSplineIcon = /* @__PURE__ */ glyph("M3 3v14h14M6 13C10-2 12 18 17 5")

/**
 * CheckCheck glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CheckCheckIcon = /* @__PURE__ */ glyph("M1 10l4 4 7-9m-3 7 2 2 8-9")

/**
 * CheckCircle2 glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CheckCircle2 = /* @__PURE__ */ glyph("M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z M6.5 10 9 12.5 13.5 7.5")

/**
 * Check glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CheckIcon = /* @__PURE__ */ glyph("M3.5 10.5 8 15 16.5 5.5")

/**
 * ChevronDown glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ChevronDownIcon = /* @__PURE__ */ glyph("M5 8l5 5 5-5")

/**
 * ChevronLeft glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ChevronLeftIcon = /* @__PURE__ */ glyph("M12 5l-5 5 5 5")

/**
 * ChevronRight glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ChevronRight = /* @__PURE__ */ glyph("M8 5.5l4.5 4.5L8 14.5")

/**
 * ChevronRight glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ChevronRightIcon = ChevronRight

/**
 * ChevronsUpDown glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ChevronsUpDownIcon = /* @__PURE__ */ glyph("M6 7l4-4 4 4m-8 6 4 4 4-4")

/**
 * CircleAlert glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CircleAlert = /* @__PURE__ */ glyph("M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z M10 6v4.5m0 3h.01")

/**
 * CircleAlert glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CircleAlertIcon = CircleAlert

/**
 * CircleCheck glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CircleCheckIcon = /* @__PURE__ */ glyph("M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z M6.5 10 9 12.5 13.5 7.5")

/**
 * CircleDot glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CircleDotIcon = /* @__PURE__ */ glyph(
  "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z M12 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0"
)

/**
 * Circle glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CircleIcon = /* @__PURE__ */ glyph("M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z")

/**
 * Clock glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ClockIcon = /* @__PURE__ */ glyph("M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z M10 5v5l3 2")

/**
 * CloudUpload glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CloudUpload = /* @__PURE__ */ glyph(
  "M5 15a3.5 3.5 0 0 1-1-6.8A6 6 0 0 1 16 9a3 3 0 0 1-1 6M10 17V9m-3 3 3-3 3 3"
)

/**
 * CodeXml glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CodeXmlIcon = /* @__PURE__ */ glyph("M6 5l-5 5 5 5m8-10 5 5-5 5M12 3 8 17")

/**
 * Columns3 glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Columns3Icon = /* @__PURE__ */ glyph("M2 4h16v12H2zM7 4v12m6-12v12")

/**
 * Combine glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CombineIcon = /* @__PURE__ */ glyph("M3 3h9v9H3zM8 12v5h9V8h-5")

/**
 * Command glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CommandIcon = /* @__PURE__ */ glyph(
  "M7 7H4.5A2.5 2.5 0 1 1 7 4.5v11a2.5 2.5 0 1 1-2.5-2.5h11a2.5 2.5 0 1 1-2.5 2.5v-11A2.5 2.5 0 1 1 15.5 7H7"
)

/**
 * Compass glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CompassIcon = /* @__PURE__ */ glyph(
  "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z M13.5 6.5 11 11l-4.5 2.5L9 9Z",
  "M13.5 6.5 11 11l-4.5 2.5L9 9Z"
)

/**
 * Copy glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Copy = /* @__PURE__ */ glyph("M7 7h10v10H7zM4 13H3V3h10v1")

/**
 * Copy glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CopyIcon = Copy

/**
 * CreditCard glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CreditCardIcon = /* @__PURE__ */ glyph("M2 4h16v12H2zM2 8h16M5 13h3")

/**
 * Database glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const DatabaseIcon = /* @__PURE__ */ glyph(
  "M3 5a7 3 0 1 0 14 0 7 3 0 1 0-14 0v10a7 3 0 0 0 14 0V5M3 10a7 3 0 0 0 14 0"
)

/**
 * DollarSign glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const DollarSignIcon = /* @__PURE__ */ glyph("M14 5Q12 4 10 4C4 4 4 9 10 10s6 6 0 6q-3 0-5-1M10 2v16")

/**
 * Download glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Download = /* @__PURE__ */ glyph("M10 2v10m-4-4 4 4 4-4M3 13v4h14v-4")

/**
 * Download glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const DownloadIcon = Download

/**
 * Droplet glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const DropletIcon = /* @__PURE__ */ glyph("M10 2C7 6 4 9 4 12a6 6 0 1 0 12 0c0-3-3-6-6-10Z")

/**
 * Ellipsis glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const EllipsisIcon = /* @__PURE__ */ glyph("M4 10h.5m5.25 0h.5m5.25 0h.5")

/**
 * Eraser glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const EraserIcon = /* @__PURE__ */ glyph("M2 12 12 2l6 6-9 9H7zM6 8l6 6m-4 3h10")

/**
 * ExternalLink glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ExternalLinkIcon = /* @__PURE__ */ glyph("M9 4H3v13h13v-6M9 11l8-8m-6 0h6v6")

/**
 * Eye glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const EyeIcon = /* @__PURE__ */ glyph("M1.5 10Q10-3 18.5 10 10 23 1.5 10ZM13 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0")

/**
 * EyeOff glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const EyeOffIcon = /* @__PURE__ */ glyph("M2 2l16 16M5 6l-3 4q5 7 11 5M8 5q5-2 10 5l-2 3")

/**
 * Factory glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FactoryIcon = /* @__PURE__ */ glyph("M2 17V8l5 3 4-3 2 1 1-7h2l2 15zM6 14h.1m4 0h.1m4 0h.1")

/**
 * FileSpreadsheet glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FileSpreadsheetIcon = /* @__PURE__ */ glyph("M4 2h8l4 4v12H4zM7 9h6v6H7zM10 9v6m-3-3h6")

/**
 * FileText glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FileText = /* @__PURE__ */ glyph(
  "M6 2.25h5.5l4.5 4.5V15q0 2.75-2.75 2.75H6q-2.5 0-2.5-2.75V5Q3.5 2.25 6 2.25ZM11 2.5v3q0 2 2 2h2.5M7 11h5.5M7 14h3"
)

/**
 * FileText glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FileTextIcon = FileText

/**
 * Filter glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FilterIcon = /* @__PURE__ */ glyph("M2 4h16l-6 7v5l-4 2v-7Z")

/**
 * Fingerprint glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Fingerprint = /* @__PURE__ */ glyph(
  "M3 9a7 7 0 1 1 14 0v2M3 12v1m2 3q1-2 1-7a4 4 0 1 1 8 0q0 6-1 8M10 9q0 6-1.5 9m8-4-.5 1"
)

/**
 * FlaskConical glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FlaskConicalIcon = /* @__PURE__ */ glyph("M7 2h6M8 2v6l-5 8q0 1 1 1h12q1 0 1-1l-5-8V2M6 12h8")

/**
 * Folder glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FolderIcon = /* @__PURE__ */ glyph(
  "M2 5q0-2 2-2h3l3 3h6q2 0 2 2v7q0 2-2 2H4q-2 0-2-2Z",
  "M2 5q0-2 2-2h3l3 3h6q2 0 2 2v7q0 2-2 2H4q-2 0-2-2Z"
)

/**
 * FolderKanban glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FolderKanbanIcon = /* @__PURE__ */ glyph(
  "M2 5q0-2 2-2h3l3 3h6q2 0 2 2v7q0 2-2 2H4q-2 0-2-2ZM6 9v4m4-4v2m4-2v3",
  "M2 5q0-2 2-2h3l3 3h6q2 0 2 2v7q0 2-2 2H4q-2 0-2-2Z"
)

/**
 * FolderOpen glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FolderOpenIcon = /* @__PURE__ */ glyph("M2 16V4h6l2 2h7v3M2 16l2-7h15l-3 7Z")

/**
 * Gauge glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const GaugeIcon = /* @__PURE__ */ glyph(
  "M4 16a8 8 0 1 1 12 0M10 4.5v1M5 9l1 .3M15 9l-1 .3M10 12l3-6M11.2 12a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 1 1 2.4 0Z"
)

/**
 * GitCommitVertical glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const GitCommitVerticalIcon = /* @__PURE__ */ glyph("M10 2v4m0 8v4M14 10a4 4 0 1 1-8 0 4 4 0 1 1 8 0")

/**
 * GitMerge glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const GitMergeIcon = /* @__PURE__ */ glyph("M5 2v16M5 6q0 5 8 6M17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0")

/**
 * GitPullRequest glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const GitPullRequestIcon = /* @__PURE__ */ glyph("M5 3v14M10 6l3-3m-3 3 3 3m-3-3h4q2 0 2 3v8")

/**
 * Globe glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const GlobeIcon = /* @__PURE__ */ glyph("M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z M2 10h16M10 2q-7 8 0 16 7-8 0-16")

/**
 * HardDrive glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const HardDriveIcon = /* @__PURE__ */ glyph("M2 11l3-7h10l3 7v5H2zM2 11h16M5 13.5h1")

/**
 * Heart glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const HeartIcon = /* @__PURE__ */ glyph("M10 17 3 10C-2 4 6 0 10 6c4-6 12-2 7 4Z")

/**
 * History glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const HistoryIcon = /* @__PURE__ */ glyph("M3 4v5h5M3 9a7 7 0 1 1 1 5M10 6v4l3 2")

/**
 * House glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const HouseIcon = /* @__PURE__ */ glyph(
  "M2.5 9Q2.5 8 3.5 7L9 2.7Q10 2 11 2.7L16.5 7Q17.5 8 17.5 9V15Q17.5 17.5 15 17.5H5Q2.5 17.5 2.5 15ZM8 14h4"
)

/**
 * Image glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ImageIcon = /* @__PURE__ */ glyph("M2 3h16v14H2zM2 14l5-5 4 4 3-3 4 4M13 7h.1")

/**
 * Inbox glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const InboxIcon = /* @__PURE__ */ glyph(
  "M2.3 10.6 4 5q.6-2 2.8-2h6.4Q15.4 3 16 5l1.7 5.6v3.8Q17.7 17 15 17H5q-2.7 0-2.7-2.6ZM2.5 10h3.7q.9 0 1.3 1a2.7 2.7 0 0 0 5 0q.4-1 1.3-1h3.7",
  "M2.5 10H7q3 5 6 0h4.5v6h-15Z"
)

/**
 * Info glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const InfoIcon = /* @__PURE__ */ glyph("M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z M10 9v5m0-8h.01")

/**
 * Italic glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ItalicIcon = /* @__PURE__ */ glyph("M9 3h7M4 17h7M12 3 8 17")

/**
 * KeyRound glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const KeyRound = /* @__PURE__ */ glyph("M9 11a5 5 0 1 1 2 2l-2 2H7v2H3v-3zM14 6h.1")

/**
 * KeyRound glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const KeyRoundIcon = KeyRound

/**
 * Keyboard glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const KeyboardIcon = /* @__PURE__ */ glyph("M1 4h18v12H1zM5 8h.1m3 0h.1m3 0h.1m3 0h.1M6 12h8")

/**
 * Languages glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const LanguagesIcon = /* @__PURE__ */ glyph("M2 5h10M7 2v3m3 0q-1 7-8 10M4 8q1 3 5 5m1 4 4-10 4 10m-6-3h5")

/**
 * Laptop glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Laptop = /* @__PURE__ */ glyph("M4 4h12v10H4zM4 14l-2 2h16l-2-2")

/**
 * Laptop glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const LaptopIcon = Laptop

/**
 * Layers glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const LayersIcon = /* @__PURE__ */ glyph(
  "M2.8 5.2 9 2.4Q10 2 11 2.4L17.2 5.2Q18.8 6 17.2 6.8L11 9.6Q10 10 9 9.6L2.8 6.8Q1.2 6 2.8 5.2ZM2 10l7 3.3q1 .5 2 0l7-3.3M2 14l7 3.3q1 .5 2 0l7-3.3",
  "M2 6l8-4 8 4-8 4Z"
)

/**
 * LayoutDashboard glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const LayoutDashboardIcon = /* @__PURE__ */ glyph("M2 3h7v8H2zM12 3h6v4h-6zM2 14h7v3H2zM12 10h6v7h-6z")

/**
 * LayoutGrid glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const LayoutGridIcon = /* @__PURE__ */ glyph(
  "M4 3h3q1 0 1 1v3q0 1-1 1H4q-1 0-1-1V4q0-1 1-1Zm9 0h3q1 0 1 1v3q0 1-1 1h-3q-1 0-1-1V4q0-1 1-1ZM4 12h3q1 0 1 1v3q0 1-1 1H4q-1 0-1-1v-3q0-1 1-1Zm9 0h3q1 0 1 1v3q0 1-1 1h-3q-1 0-1-1v-3q0-1 1-1Z",
  "M3 3h5v5H3zM12 12h5v5h-5z"
)

/**
 * LayoutPanelLeft glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const LayoutPanelLeftIcon = /* @__PURE__ */ glyph(
  "M4.5 3h11Q18 3 18 5.5v9q0 2.5-2.5 2.5h-11Q2 17 2 14.5v-9Q2 3 4.5 3ZM8 3v14M8 10h10",
  "M2 3h6v14H2z"
)

/**
 * Link2 glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Link2 = /* @__PURE__ */ glyph("M7 6H6a4 4 0 1 0 0 8h1m6-8h1a4 4 0 1 1 0 8h-1M6 10h8")

/**
 * Link2Off glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Link2Off = /* @__PURE__ */ glyph("M3 2l14 16M5 6a4 4 0 0 0 1 8h2m4-8h2a4 4 0 0 1 2 7")

/**
 * Link glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const LinkIcon = /* @__PURE__ */ glyph("M8 6l2-2a4 4 0 0 1 6 6l-2 2M6 8l-2 2a4 4 0 0 0 6 6l2-2M7 13l6-6")

/**
 * List glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ListIcon = /* @__PURE__ */ glyph("M3 5h.35M7 5h10M3 10h.35M7 10h10M3 15h.35M7 15h7")

/**
 * Lock glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const LockIcon = /* @__PURE__ */ glyph("M4 8h12v9H4zM6 8V6a4 4 0 1 1 8 0v2M10 12v1")

/**
 * LogOut glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const LogOut = /* @__PURE__ */ glyph("M9 3H3v14h6m-1-7h10m-4-4 4 4-4 4")

/**
 * LogOut glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const LogOutIcon = LogOut

/**
 * Mail glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Mail = /* @__PURE__ */ glyph(
  "M4.5 3h11Q18 3 18 5.5v9q0 2.5-2.5 2.5h-11Q2 17 2 14.5v-9Q2 3 4.5 3ZM3 5l6 5q1 1 2 0l6-5",
  "M3 4l7 6 7-6Z"
)

/**
 * Mail glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MailIcon = Mail

/**
 * MailPlus glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MailPlusIcon = /* @__PURE__ */ glyph("M10 16H2V4h16v5M2 5l8 6 8-6m-5 10h6m-3-3v6")

/**
 * Megaphone glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MegaphoneIcon = /* @__PURE__ */ glyph("M2 7h4l10-4v13L6 12H2zM5 12l2 5h2M6 7v5")

/**
 * Menu glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MenuIcon = /* @__PURE__ */ glyph("M3 5h14M3 10h14M3 15h14")

/**
 * MessageCircle glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MessageCircleIcon = /* @__PURE__ */ glyph(
  "M17.7 9.3c0 4-3.3 7-7.6 7q-2 0-3.3-.6l-4 1.2 1.1-3.6A6.6 6.6 0 0 1 2.3 9.3C2.3-.3 17.7-.3 17.7 9.3ZM7 8h6M7 11h3"
)

/**
 * MessageSquare glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MessageSquareIcon = /* @__PURE__ */ glyph("M2 3h16v11H8l-5 4v-4H2z")

/**
 * MessagesSquare glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MessagesSquareIcon = /* @__PURE__ */ glyph("M2 3h12v9H7l-4 3v-3H2zM17 7v10l-3-2h-4")

/**
 * Minus glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MinusIcon = /* @__PURE__ */ glyph("M3 10h14")

/**
 * Monitor glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MonitorIcon = /* @__PURE__ */ glyph(
  "M3 3h14q1 0 1 1v9q0 1-1 1H3q-1 0-1-1V4q0-1 1-1ZM10 14v3m-4 0h8",
  "M2 3h16v11H2z"
)

/**
 * Moon glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Moon = /* @__PURE__ */ glyph("M16.8 12a7.4 7.4 0 0 1-9-9 7.5 7.5 0 1 0 9 9Z")

/**
 * Moon glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MoonIcon = Moon

/**
 * MoreHorizontal glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MoreHorizontalIcon = /* @__PURE__ */ glyph("M4 10h.5m5.25 0h.5m5.25 0h.5")

/**
 * MousePointerClick glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MousePointerClickIcon = /* @__PURE__ */ glyph(
  "M6 6l12 5-5 2-2 5zM2 6h1m3-4v1M2 2l1 1m8-1-1 1M2 11l1-1",
  "M6 6l12 5-5 2-2 5z"
)

/**
 * MoveHorizontal glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MoveHorizontalIcon = /* @__PURE__ */ glyph("M2 10h16m-4-4 4 4-4 4M6 6l-4 4 4 4")

/**
 * Newspaper glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const NewspaperIcon = /* @__PURE__ */ glyph("M3 3h12v12l1 2H3zM18 8v7l-2 2M6 7h6m-6 3h6m-6 3h3")

/**
 * Orbit glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const OrbitIcon = /* @__PURE__ */ glyph(
  "M14 10a4 4 0 1 1-8 0 4 4 0 1 1 8 0M6 3A8 8 0 0 1 17 14M14 17A8 8 0 0 1 3 6M3 4h.5M17 16h.5"
)

/**
 * Palette glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PaletteIcon = /* @__PURE__ */ glyph(
  "M18 9a8 8 0 1 0-9 9q3 0 2-3-1-3 3-3 4 0 4-3ZM6 8h.2m3-3h.2m4 2h.2M6 12h.2"
)

/**
 * PanelLeft glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PanelLeftIcon = /* @__PURE__ */ glyph(
  "M4.5 3h11Q18 3 18 5.5v9q0 2.5-2.5 2.5h-11Q2 17 2 14.5v-9Q2 3 4.5 3ZM8 3v14",
  "M2 3h6v14H2z"
)

/**
 * Pause glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Pause = /* @__PURE__ */ glyph("M7 4v12m6-12v12")

/**
 * Pause glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PauseIcon = Pause

/**
 * Pencil glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PencilIcon = /* @__PURE__ */ glyph("M3 13 14 2l4 4L7 17l-5 1zM11 5l4 4")

/**
 * Pin glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PinIcon = /* @__PURE__ */ glyph("M9 2l9 9-4 1-3 4-7-7 4-3zM7 13l-5 5")

/**
 * Play glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Play = /* @__PURE__ */ glyph("M5 3l12 7-12 7z")

/**
 * Play glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PlayIcon = Play

/**
 * Plug glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PlugIcon = /* @__PURE__ */ glyph("M6 7V2m8 5V2M4 7h12v2a6 6 0 0 1-12 0zM10 15v3")

/**
 * Plus glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PlusIcon = /* @__PURE__ */ glyph("M3 10h14M10 3v14")

/**
 * Presentation glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PresentationIcon = /* @__PURE__ */ glyph("M2 3h16M3 3v11h14V3M10 14v4M6 10l3-3 2 2 3-3")

/**
 * Puzzle glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PuzzleIcon = /* @__PURE__ */ glyph(
  "M3 3h5a2 2 0 0 0 4 0h5v5a2 2 0 0 0 0 4v5h-5a2 2 0 1 0-4 0H3v-5a2 2 0 1 0 0-4Z"
)

/**
 * QrCode glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const QrCodeIcon = /* @__PURE__ */ glyph("M2 2h6v6H2zM12 2h6v6h-6zM2 12h6v6H2zM12 12h3v3h3m-6 3h2m4-6v.2m0 6h.1")

/**
 * Quote glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const QuoteIcon = /* @__PURE__ */ glyph("M2 5h6v6l-4 4m-2-10v5h6m4-5h6v6l-4 4m-2-10v5h6")

/**
 * Receipt glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ReceiptIcon = /* @__PURE__ */ glyph("M4 2l3 2 3-2 3 2 3-2v16l-3-2-3 2-3-2-3 2zM7 8h6m-6 4h4")

/**
 * RefreshCw glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const RefreshCwIcon = /* @__PURE__ */ glyph("M3 9a7 7 0 0 1 14-1m-4 0h4V4M17 11a7 7 0 0 1-14 1m4 0H3v4")

/**
 * Rocket glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const RocketIcon = /* @__PURE__ */ glyph(
  "M7 8q3-6 11-6 0 8-6 11L7 8ZM7 8H3l3-3h3m3 8v4l3-3v-3M6 14l-3 3m10-10h.2"
)

/**
 * RotateCcw glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const RotateCcwIcon = /* @__PURE__ */ glyph("M3 4v5h5M3 9a7 7 0 1 1 1 5")

/**
 * RotateCw glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const RotateCwIcon = /* @__PURE__ */ glyph("M17 4v5h-5m5 0a7 7 0 1 0-1 5")

/**
 * Save glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const SaveIcon = /* @__PURE__ */ glyph("M3 3h11l3 3v11H3zM7 3v5h6V3M7 17v-5h6v5")

/**
 * Search glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Search = /* @__PURE__ */ glyph("M14 8.3a5.7 5.7 0 1 1-11.4 0 5.7 5.7 0 0 1 11.4 0ZM12.6 12.6l4.7 4.7")

/**
 * Search glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const SearchIcon = Search

/**
 * Send glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Send = /* @__PURE__ */ glyph("M2 3l16 7-16 7 2-7zM4 10h8")

/**
 * Send glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const SendIcon = Send

/**
 * Settings glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const SettingsIcon = /* @__PURE__ */ glyph(
  "M8 2h4l1 2 3 1 2 3-2 2 2 2-2 3-3 1-1 2H8l-1-2-3-1-2-3 2-2-2-2 2-3 3-1zM13 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0"
)

/**
 * Share2 glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Share2Icon = /* @__PURE__ */ glyph(
  "M6 9l7-4m-7 6 7 4M6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 16a2 2 0 1 1-4 0 2 2 0 1 1 4 0"
)

/**
 * Share glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ShareIcon = /* @__PURE__ */ glyph("M3 10v7h14v-7M10 12V2M6 6l4-4 4 4")

/**
 * ShieldCheck glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ShieldCheck = /* @__PURE__ */ glyph(
  "M10 2l7 3v5q0 5-7 8-7-3-7-8V5z M7 10l2 2 4-5",
  "M10 2l7 3v5q0 5-7 8-7-3-7-8V5z"
)

/**
 * ShieldCheck glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ShieldCheckIcon = ShieldCheck

/**
 * Shield glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ShieldIcon = /* @__PURE__ */ glyph("M10 2l7 3v5q0 5-7 8-7-3-7-8V5z")

/**
 * ShieldOff glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ShieldOff = /* @__PURE__ */ glyph("M2 2l16 16M3 6v4q0 5 7 8l3-2M8 3l2-1 7 3v5l-1 2")

/**
 * SlidersHorizontal glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const SlidersHorizontalIcon = /* @__PURE__ */ glyph(
  "M2 6h4m4 0h8M2 14h9m4 0h3M10 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M15 14a2 2 0 1 1-4 0 2 2 0 1 1 4 0"
)

/**
 * Smartphone glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const SmartphoneIcon = /* @__PURE__ */ glyph("M5 2h10v16H5zM9 15h2")

/**
 * Sparkles glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const SparklesIcon = /* @__PURE__ */ glyph("M8 3Q8 10 1 10q7 0 7 7 0-7 7-7-7 0-7-7ZM16 2v4m-2-2h4")

/**
 * SquareKanban glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const SquareKanbanIcon = /* @__PURE__ */ glyph("M3 3h14v14H3zM7 7v6m3-6v4m3-4v2")

/**
 * Star glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const StarIcon = /* @__PURE__ */ glyph("M10 2l2.5 5 5.5 1-4 4 1 6-5-3-5 3 1-6-4-4 5.5-1Z")

/**
 * Store glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const StoreIcon = /* @__PURE__ */ glyph("M4 10v7h12v-7M2 8l2-5h12l2 5q-2 4-5 0-3 4-6 0-3 4-5 0ZM8 17v-4h4v4")

/**
 * Sun glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Sun = /* @__PURE__ */ glyph(
  "M14 10a4 4 0 1 1-8 0 4 4 0 1 1 8 0M10 1.5V3m0 14v1.5M1.5 10H3m14 0h1.5M4 4l1 1m10 10 1 1M4 16l1-1M15 5l1-1"
)

/**
 * Sun glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const SunIcon = Sun

/**
 * SunMoon glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const SunMoonIcon = /* @__PURE__ */ glyph("M14 11a5 5 0 0 1-5-6 5.5 5.5 0 1 0 5 6ZM15 2v5m-2.5-2.5h5")

/**
 * Table glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const TableIcon = /* @__PURE__ */ glyph(
  "M4.5 3h11Q18 3 18 5.5v9q0 2.5-2.5 2.5h-11Q2 17 2 14.5v-9Q2 3 4.5 3ZM2 8h16M2 12.5h16M8 8v9",
  "M2 3h16v5H2z"
)

/**
 * Terminal glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const TerminalIcon = /* @__PURE__ */ glyph("M3 5l5 5-5 5m7 0h7")

/**
 * TextCursorInput glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const TextCursorInputIcon = /* @__PURE__ */ glyph(
  "M7.5 2q2.5 0 2.5 2v12q0 2 2.5 2M12.5 2Q10 2 10 4M7.5 18q2.5 0 2.5-2M6 5H4Q2 5 2 7v6q0 2 2 2h2M14 5h2q2 0 2 2v6q0 2-2 2h-2"
)

/**
 * ThumbsUp glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ThumbsUpIcon = /* @__PURE__ */ glyph("M2 9h4l4-7q3 0 2 6h5q2 0-1 9H6V9M2 9v8h4")

/**
 * Ticket glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Ticket = /* @__PURE__ */ glyph("M2 5h16v3a2 2 0 0 0 0 4v3H2v-3a2 2 0 0 0 0-4zM12 5v2m0 3v.1m0 3v2")

/**
 * Trash2 glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Trash2Icon = /* @__PURE__ */ glyph("M2 5h16M5 5l1 13h8l1-13M8 5V2h4v3M9 9v5m2-5v5")

/**
 * TrendingDown glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const TrendingDownIcon = /* @__PURE__ */ glyph("M2 5l6 6 4-4 6 7m-5 0h5V9")

/**
 * TrendingUp glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const TrendingUpIcon = /* @__PURE__ */ glyph("M2 15l6-6 4 4 6-7m-5 0h5v5")

/**
 * TriangleAlert glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const TriangleAlertIcon = /* @__PURE__ */ glyph("M10 2l9 15H1zM10 8v3m0 3h.01")

/**
 * Underline glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UnderlineIcon = /* @__PURE__ */ glyph("M5 3v6a5 5 0 0 0 10 0V3M3 17h14")

/**
 * Undo glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UndoIcon = /* @__PURE__ */ glyph("M7 4 2 9l5 5M2 9h9q6 0 6 7")

/**
 * Unplug glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UnplugIcon = /* @__PURE__ */ glyph("M3 2l15 16M14 2v4m-4 1h6v3M4 7v2q0 6 7 6v3")

/**
 * Upload glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UploadIcon = /* @__PURE__ */ glyph("M10 12V2M6 6l4-4 4 4M3 13v4h14v-4")

/**
 * User glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UserIcon = /* @__PURE__ */ glyph("M13.5 6a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM3 17q1-5 7-5t7 5")

/**
 * UserMinus glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UserMinusIcon = /* @__PURE__ */ glyph("M11 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M2 17q1-5 6-5t6 5m-1-8h5")

/**
 * UserPlus glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UserPlus = /* @__PURE__ */ glyph("M11 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M2 17q1-5 6-5t6 5m-1-8h5 M15.5 6.5v5")

/**
 * UserPlus glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UserPlusIcon = UserPlus

/**
 * UserRound glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UserRound = /* @__PURE__ */ glyph(
  "M13.5 6a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM3 17q1-5 7-5t7 5",
  "M13.5 6a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z"
)

/**
 * UserRound glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UserRoundIcon = UserRound

/**
 * Users glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UsersIcon = /* @__PURE__ */ glyph(
  "M10 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M2 17q0-5 5-5t5 5m1-14q5 3 0 6m1 3q4 1 4 5"
)

/**
 * Wallet glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const WalletIcon = /* @__PURE__ */ glyph("M17 6H3l11-4v4M3 6v11h14V6M17 10h-5v3h5")

/**
 * Workflow glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const Workflow = /* @__PURE__ */ glyph("M2 2h6v6H2zM12 12h6v6h-6zM5 8v5q0 2 2 2h5")

/**
 * X glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const X = /* @__PURE__ */ glyph("M4 4l12 12M16 4 4 16")

/**
 * X glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const XIcon = X

/**
 * Zap glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ZapIcon = /* @__PURE__ */ glyph("M12 1 3 11h6l-1 8 9-11h-6Z")

/**
 * ZoomIn glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ZoomInIcon = /* @__PURE__ */ glyph(
  "M14 8.5a5.75 5.75 0 1 1-11.5 0 5.75 5.75 0 1 1 11.5 0ZM12.5 12.5l5 5 M5.5 8.5H11M8.25 6v5"
)

/**
 * ZoomOut glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ZoomOutIcon = /* @__PURE__ */ glyph(
  "M14 8.5a5.75 5.75 0 1 1-11.5 0 5.75 5.75 0 1 1 11.5 0ZM12.5 12.5l5 5 M5.5 8.5H11"
)

/**
 * Project glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ProjectIcon = /* @__PURE__ */ glyph(
  "M3 5.5 9 2.5q1-.5 2 0l6 3q.8.4.8 1.5v6q0 1.1-.8 1.5l-6 3q-1 .5-2 0l-6-3q-.8-.4-.8-1.5V7q0-1.1.8-1.5ZM2.5 6 10 10 17.5 6M10 10v7.5",
  "M10 10 17.5 6v8L10 18Z"
)

/**
 * Issues glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const IssuesIcon = /* @__PURE__ */ glyph(
  "M2.5 7V5A2.5 2.5 0 0 1 5 2.5h2m6 0h2A2.5 2.5 0 0 1 17.5 5v2m0 6v2a2.5 2.5 0 0 1-2.5 2.5h-2m-6 0H5A2.5 2.5 0 0 1 2.5 15v-2M13 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  "M13 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0"
)

/**
 * Compose glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ComposeIcon = /* @__PURE__ */ glyph(
  "M10 3H6Q3 3 3 6v8q0 3 3 3h8q3 0 3-3v-4M8 12l.7-3 6.9-6.9q1.1-1 2.3.2t.1 2.2L11 11.4Z"
)

/**
 * Review glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ReviewIcon = /* @__PURE__ */ glyph(
  "M5 7v6m10 0V8q0-3-3-3h-2m2-2-2 2 2 2M7 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM7 15a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 15a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z"
)

/**
 * Automation glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const AutomationIcon = /* @__PURE__ */ glyph("M4 7l2-3h8l2 3M3 10l-1 2 4 6h3m3 0h2l4-6-1-2M11 6l-4 5h6l-4 5")

/**
 * Roadmap glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const RoadmapIcon = /* @__PURE__ */ glyph(
  "M2 5l5-3 6 3 5-3v13l-5 3-6-3-5 3ZM7 2v13M13 5v13",
  "M7 2l6 3v13l-6-3Z"
)

/**
 * Milestone glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MilestoneIcon = /* @__PURE__ */ glyph(
  "M4 18V3q3-2 6 0t6 0v9q-3 2-6 0t-6 0",
  "M4 3q3-2 6 0t6 0v9q-3 2-6 0t-6 0Z"
)

/**
 * Cycle glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CycleIcon = /* @__PURE__ */ glyph("M3 9a7 7 0 0 1 12-4l2 2m0-4v4h-4M17 11a7 7 0 0 1-12 4l-2-2m0 4v-4h4")

/**
 * Team glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const TeamIcon = /* @__PURE__ */ glyph(
  "M4 3Q2 3 2 5v10q0 2 2 2h12q2 0 2-2V5q0-2-2-2ZM5 17q0-5 5-5t5 5M12.5 7.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z"
)

/**
 * Workspace glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const WorkspaceIcon = /* @__PURE__ */ glyph(
  "M2.5 16V6Q2.5 4 5 4h10q2.5 0 2.5 2v10q0 1-1 1h-13q-1 0-1-1ZM3 8h14M7 8v9",
  "M3 8h4v9H3Z"
)

/**
 * Server glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ServerIcon = /* @__PURE__ */ glyph(
  "M4 2.5h12q2 0 2 2v2q0 2-2 2H4q-2 0-2-2v-2q0-2 2-2ZM4 11.5h12q2 0 2 2v2q0 2-2 2H4q-2 0-2-2v-2q0-2 2-2ZM5 5.5h.4M5 14.5h.4"
)

/**
 * Cpu glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CpuIcon = /* @__PURE__ */ glyph(
  "M6 4h8q2 0 2 2v8q0 2-2 2H6q-2 0-2-2V6q0-2 2-2ZM7.5 7.5h5v5h-5ZM7 2v2m6-2v2M7 16v2m6-2v2M2 7h2m-2 6h2m12-6h2m-2 6h2"
)

/**
 * Memory glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MemoryIcon = /* @__PURE__ */ glyph("M2 5h16v9H2zM5 14v2m5-2v2m5-2v2M5 8v3m5-3v3m5-3v3")

/**
 * Container glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ContainerIcon = /* @__PURE__ */ glyph("M2 6l5-3h11v11l-5 3H2zM2 6h11l5-3M13 6v11M5 9v5m4-5v5")

/**
 * Network glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const NetworkIcon = /* @__PURE__ */ glyph("M8 2h4v4H8zM2 14h5v4H2zM13 14h5v4h-5zM10 6v4M4.5 14v-4h11v4")

/**
 * GlobeGrid glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const GlobeGridIcon = /* @__PURE__ */ glyph(
  "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM2 10h16M10 2Q3 10 10 18Q17 10 10 2Z"
)

/**
 * Route glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const RouteIcon = /* @__PURE__ */ glyph(
  "M6 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM18 15a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM6 5h8a2.5 2.5 0 0 1 0 5H6a2.5 2.5 0 0 0 0 5h8"
)

/**
 * Queue glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const QueueIcon = /* @__PURE__ */ glyph("M3 5h14M3 10h8m-8 5h8m3-6 4 3-4 3Z")

/**
 * MapPin glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MapPinIcon = /* @__PURE__ */ glyph(
  "M17 8q0 4-7 10Q3 12 3 8a7 7 0 0 1 14 0ZM12.5 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z"
)

/**
 * Wifi glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const WifiIcon = /* @__PURE__ */ glyph("M2 7q8-8 16 0M5 10q5-5 10 0M8 13q2-2 4 0M10 16h.1")

/**
 * Offline glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const OfflineIcon = /* @__PURE__ */ glyph(
  "M2 2l16 16M2 7q1-1 3-2M9 4q5-.5 9 3M5 10l3-2m6 1 1 1M8 13q2-2 4 0M10 16h.1"
)

/**
 * Cloud glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CloudIcon = /* @__PURE__ */ glyph("M5 16a4 4 0 0 1-1-7.8A6 6 0 0 1 15.7 9 3.6 3.6 0 0 1 15 16Z")

/**
 * Trace glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const TraceIcon = /* @__PURE__ */ glyph("M2 3h16v3H2zM6 9h10v3H6zM10 15h7v3h-7zM3 6v4.5h3M7 12v4.5h3")

/**
 * Pulse glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PulseIcon = /* @__PURE__ */ glyph("M2 10h4l2-6 4 12 2-6h4")

/**
 * Webhook glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const WebhookIcon = /* @__PURE__ */ glyph(
  "M8 7a3.5 3.5 0 1 1 5-1M10 5 5 14m-2-3a3.5 3.5 0 1 0 5 3h7M12 16a3.5 3.5 0 1 0 1-5l-2-3"
)

/**
 * Timer glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const TimerIcon = /* @__PURE__ */ glyph("M17 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM8 1.5h4M10 4V2m0 9 3-3m2-2 2-2")

/**
 * Signal glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const SignalIcon = /* @__PURE__ */ glyph("M3 16v-2m4 2v-6m5 6V6m5 10V2")

/**
 * ChartArea glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ChartAreaIcon = /* @__PURE__ */ glyph("M2 3v14h16M5 14V9l4-4 4 4 4-5v10Z")

/**
 * Branch glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const BranchIcon = /* @__PURE__ */ glyph(
  "M5 2v12M7 16a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM15 6q0 5-5 5t-5 3"
)

/**
 * Deploy glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const DeployIcon = /* @__PURE__ */ glyph("M2 17 10 2l8 15-8-4ZM10 13V8")

/**
 * Rollback glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const RollbackIcon = /* @__PURE__ */ glyph("M3 9a7 7 0 1 1 2 6M3 3v6h6M10 6v4l3 2")

/**
 * Tag glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const TagIcon = /* @__PURE__ */ glyph("M2 4q0-2 2-2h6l8 8-8 8-8-8ZM6 6h.2")

/**
 * Wrench glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const WrenchIcon = /* @__PURE__ */ glyph("M12 3a5 5 0 0 0-5 6l-5 5q-1 2 1 3t3 0l5-5q7 1 7-6l-4 3-3-3 3-3Z")

/**
 * TestTube glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const TestTubeIcon = /* @__PURE__ */ glyph("M6 2h8M8 2v7l-5 7q-1 2 2 2h10q3 0 2-2l-5-7V2M6 12h8")

/**
 * Scan glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ScanIcon = /* @__PURE__ */ glyph(
  "M2 7V4q0-2 2-2h3m6 0h3q2 0 2 2v3M2 13v3q0 2 2 2h3m6 0h3q2 0 2-2v-3M3 10h14"
)

/**
 * Session glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const SessionIcon = /* @__PURE__ */ glyph("M11 15H4q-2 0-2-2V5q0-2 2-2h11q2 0 2 2v2M6 18h4M13 9h5v9h-5Z")

/**
 * Passkey glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PasskeyIcon = /* @__PURE__ */ glyph(
  "M10 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM2 16q0-5 5-5 2 0 3 1M18 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM15 13v5l2-1"
)

/**
 * Unlock glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UnlockIcon = /* @__PURE__ */ glyph(
  "M6 9V6a4 4 0 0 1 8 0M5 9h10q2 0 2 2v5q0 2-2 2H5q-2 0-2-2v-5q0-2 2-2ZM10 13v2"
)

/**
 * Vault glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const VaultIcon = /* @__PURE__ */ glyph(
  "M4 2h12q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V4q0-2 2-2ZM12 10a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM15 8v4"
)

/**
 * Token glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const TokenIcon = /* @__PURE__ */ glyph("M10 2 18 6v8l-8 4-8-4V6ZM13 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z")

/**
 * IdCard glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const IdCardIcon = /* @__PURE__ */ glyph(
  "M4 4h12q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM8 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM4.5 13q2-3 4 0M12 8h3m-3 4h2"
)

/**
 * Audit glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const AuditIcon = /* @__PURE__ */ glyph("M5 3H3v15h14V3h-2M7 2h6v3H7ZM6 9h7m-7 4h5")

/**
 * Firewall glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FirewallIcon = /* @__PURE__ */ glyph("M2 3h16v14H2ZM2 8h16M2 12h16M7 3v5m6 4v5M10 8v4")

/**
 * UserCheck glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UserCheckIcon = /* @__PURE__ */ glyph(
  "M11 6a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM2 17q0-5 5-5 2 0 3 1M12 12l2 2 4-5"
)

/**
 * UserRemove glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const UserRemoveIcon = /* @__PURE__ */ glyph(
  "M11 6a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM2 17q0-5 5-5 2 0 3 1M13 9l5 5m0-5-5 5"
)

/**
 * Certificate glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CertificateIcon = /* @__PURE__ */ glyph(
  "M15 7a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM6 11l-1 7 5-3 5 3-1-7M8 7l1 1 3-3"
)

/**
 * Package glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PackageIcon = /* @__PURE__ */ glyph("M2 6l8-4 8 4v8l-8 4-8-4ZM2 6l8 4 8-4M10 10v8M6 4l8 4v4")

/**
 * FolderPlus glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FolderPlusIcon = /* @__PURE__ */ glyph("M2 16V4h6l2 2h8v10ZM10 8v6m-3-3h6")

/**
 * FolderSync glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FolderSyncIcon = /* @__PURE__ */ glyph(
  "M8 16H2V4h6l2 2h8v3M11 14a3 3 0 0 1 6-1h-2m2 0v-2M17 16q-3 4-6 0h2"
)

/**
 * FileCode glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FileCodeIcon = /* @__PURE__ */ glyph("M5 2h7l4 4v12H4V2ZM8 8l-2 3 2 3m4-6 2 3-2 3")

/**
 * FilePlus glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FilePlusIcon = /* @__PURE__ */ glyph("M4 2h8l4 4v12H4ZM10 8v6m-3-3h6")

/**
 * FileCheck glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FileCheckIcon = /* @__PURE__ */ glyph("M4 2h8l4 4v12H4ZM7 11l2 2 4-5")

/**
 * Paperclip glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PaperclipIcon = /* @__PURE__ */ glyph("M7 10l6-6q3-3 5 0 1 2-1 4l-8 8a4 4 0 0 1-6-6l7-7M6 12l7-7")

/**
 * Video glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const VideoIcon = /* @__PURE__ */ glyph("M4 5h7q2 0 2 2v6q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM13 9l5-3v8l-5-3")

/**
 * Camera glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CameraIcon = /* @__PURE__ */ glyph("M2 6h4l1-3h6l1 3h4v11H2ZM13 11a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z")

/**
 * Music glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MusicIcon = /* @__PURE__ */ glyph(
  "M8 14V5l9-2v10M8 8l9-2M8 15a3 2.4 0 1 1-6 0 3 2.4 0 1 1 6 0ZM17 13a3 2.4 0 1 1-6 0 3 2.4 0 1 1 6 0Z"
)

/**
 * Microphone glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const MicrophoneIcon = /* @__PURE__ */ glyph("M7 5a3 3 0 0 1 6 0v4a3 3 0 0 1-6 0ZM4 9a6 6 0 0 0 12 0M10 15v3")

/**
 * Headphones glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const HeadphonesIcon = /* @__PURE__ */ glyph(
  "M2 14v-4a8 8 0 1 1 16 0v4M2 11h4v6H4q-2 0-2-2ZM18 11h-4v6h2q2 0 2-2Z"
)

/**
 * Crop glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CropIcon = /* @__PURE__ */ glyph("M5 2v13h13M2 5h13v13")

/**
 * Scissors glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ScissorsIcon = /* @__PURE__ */ glyph(
  "M8 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM7 7l10 10M7 13 17 3"
)

/**
 * Film glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const FilmIcon = /* @__PURE__ */ glyph("M2 3h16v14H2ZM6 3v14m8-14v14M2 8h4m-4 4h4m8-4h4m-4 4h4M6 10h8")

/**
 * Bookmark glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const BookmarkIcon = /* @__PURE__ */ glyph("M5 2h10v16l-5-4-5 4Z")

/**
 * Notebook glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const NotebookIcon = /* @__PURE__ */ glyph("M4 2h13v16H4ZM2 6h4m-4 4h4m-4 4h4M10 6h4")

/**
 * Calculator glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const CalculatorIcon = /* @__PURE__ */ glyph(
  "M4 2h12v16H4ZM7 5h6M7 9h.1M10 9h.1M13 9h.1M7 12h.1M10 12h.1M13 12v3M7 15h.1M10 15h.1"
)

/**
 * Bot glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const BotIcon = /* @__PURE__ */ glyph("M4 6h12q2 0 2 2v7q0 2-2 2H4q-2 0-2-2V8q0-2 2-2ZM10 2v4M7 10v2m6-2v2")

/**
 * Model glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const ModelIcon = /* @__PURE__ */ glyph("M10 2l8 12H2ZM2 14l8 4 8-4M10 2v16")

/**
 * Prompt glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const PromptIcon = /* @__PURE__ */ glyph("M3 4l6 6-6 6m7 0h7")

/**
 * Braces glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const BracesIcon = /* @__PURE__ */ glyph(
  "M7 2Q4 2 4 5v2q0 3-2 3 2 0 2 3v2q0 3 3 3M13 2q3 0 3 3v2q0 3 2 3-2 0-2 3v2q0 3-3 3"
)

/**
 * Hash glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const HashIcon = /* @__PURE__ */ glyph("M8 2 5 18M15 2l-3 16M3 7h15M2 13h15")

/**
 * Split glyph.
 * @category icons
 * @stability unstable
 * @since 0.0.1
 */
export const SplitIcon = /* @__PURE__ */ glyph("M3 10h4q3 0 4-3t6-3M14 1.5 17 4l-3 3M7 10q3 0 4 3t6 3M14 13l3 3-3 2.5")
