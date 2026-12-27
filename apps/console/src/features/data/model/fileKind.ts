/**
 * What a file is, read from its name, for the icon beside it.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The kinds of file the lists tell apart.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type FileKind = "image" | "video" | "audio" | "archive" | "document" | "sheet" | "code" | "file"

const extensions: Readonly<Record<Exclude<FileKind, "file">, ReadonlyArray<string>>> = {
  image: ["png", "jpg", "jpeg", "gif", "webp", "avif", "heic", "svg", "bmp", "tiff"],
  video: ["mp4", "mov", "webm", "mkv", "avi", "m4v"],
  audio: ["mp3", "wav", "m4a", "flac", "ogg", "aac", "opus"],
  archive: ["zip", "tar", "gz", "tgz", "7z", "rar", "bz2", "xz", "zst"],
  document: ["pdf", "doc", "docx", "txt", "md", "rtf", "odt", "epub", "pages"],
  sheet: ["csv", "tsv", "xls", "xlsx", "ods", "numbers"],
  code: ["json", "js", "ts", "tsx", "html", "css", "xml", "yaml", "yml", "sql", "sh", "py"]
}

const kinds = new Map(
  Object.entries(extensions).flatMap(([kind, names]) => names.map((name) => [name, kind as FileKind] as const))
)

/**
 * The kind of the file called `name`. An unknown or missing extension is a plain `file`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function fileKind(name: string): FileKind {
  const extension = /\.([^.]+)$/.exec(name)?.[1]

  return extension === undefined ? "file" : kinds.get(extension.toLowerCase()) ?? "file"
}
