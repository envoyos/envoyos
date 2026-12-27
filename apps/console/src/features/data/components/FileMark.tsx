/**
 * The coloured icon of a file or of the work done on it.
 * @stability unstable
 * @since 0.0.1
 */
import {
  ArchiveIcon,
  CodeXmlIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FilmIcon,
  ImageIcon,
  MusicIcon,
  ScanIcon,
  ShieldCheckIcon,
  type SystemIcon
} from "@envoyos/ui/icons"

import { fileKind } from "../model/fileKind.ts"
import type { Upload } from "../model/uploadActivity.ts"

type Mark = readonly [Icon: SystemIcon, tone: string]

const plain: Mark = [FileTextIcon, "bg-field text-icon"]

const files = {
  image: [ImageIcon, "bg-sky/15 text-sky"],
  video: [FilmIcon, "bg-chart-2/15 text-chart-2"],
  audio: [MusicIcon, "bg-chart-1/15 text-chart-1"],
  archive: [ArchiveIcon, "bg-sun/20 text-sun"],
  document: [FileTextIcon, "bg-chart-1/15 text-chart-1"],
  sheet: [FileSpreadsheetIcon, "bg-chart-3/15 text-chart-3"],
  code: [CodeXmlIcon, "bg-chart-3/15 text-chart-3"],
  file: plain
} satisfies Record<ReturnType<typeof fileKind>, Mark>

const jobs: Readonly<Record<string, Mark>> = {
  ocr: [ScanIcon, "bg-chart-1/15 text-chart-1"],
  thumbnail: [ImageIcon, "bg-sky/15 text-sky"],
  scan: [ShieldCheckIcon, "bg-chart-3/15 text-chart-3"],
  pdf: [FileTextIcon, "bg-chart-2/15 text-chart-2"]
}

/**
 * The mark of one upload or processing job.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FileMark({ row }: { row: Upload }) {
  const [Icon, tone] = row.section === "Transfer" ? files[fileKind(row.name)] : jobs[row.kind] ?? plain

  return (
    <span aria-hidden="true" className={"grid size-7 shrink-0 place-items-center rounded-md " + tone}>
      <Icon size={16} />
    </span>
  )
}
