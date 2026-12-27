/**
 * How the Services page words the server's own check of a service.
 * @stability unstable
 * @since 0.0.1
 */
import * as Icons from "@envoyos/ui/icons"

import { humanize } from "../../../lib/humanize.ts"
import type { Page } from "../../shell/model/pages.ts"
import type { ServiceCheck } from "../atoms/services.ts"

const providerNames = new Map([
  ["postgres", "PostgreSQL"],
  ["r2", "Cloudflare R2"],
  ["s3", "S3"],
  ["minio", "MinIO"],
  ["clamav", "ClamAV"],
  ["ffmpeg", "FFmpeg"],
  ["nats", "NATS"],
  ["ses", "Amazon SES"],
  ["sns", "Amazon SNS"],
  ["smtp", "SMTP"],
  ["kms", "KMS"],
  ["environment", "Built in"],
  ["in-process", "Built in"]
])

const details = new Map([
  // The status beside it already says as much.
  ["Configuration only", ""],
  ["Not enabled", ""],
  ["Read check failed", "Couldn’t read from this service"],
  ["Broker reachable", ""],
  ["Missing ERROR_DSN", "Add a Sentry DSN to send error reports"]
])

/**
 * What the check found, or an empty text when it has nothing to add.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const checkDetail = ({ detail }: ServiceCheck) => details.get(detail) ?? detail

/**
 * The product behind a service, or an empty text when it is off.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const checkProvider = ({ provider }: ServiceCheck) =>
  provider === "off" ? "" : providerNames.get(provider) ?? humanize(provider)

/**
 * The icon of each service the page lists without a setup of its own.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const checkIcons: Readonly<Record<string, Icons.SystemIcon>> = {
  Database: Icons.DatabaseIcon,
  Inbox: Icons.InboxIcon,
  Email: Icons.MailIcon,
  Cache: Icons.ZapIcon,
  Embeddings: Icons.LayersIcon,
  Search: Icons.Search,
  Realtime: Icons.ActivityIcon,
  Credentials: Icons.KeyRound,
  "Rate limits": Icons.GaugeIcon,
  Media: Icons.ImageIcon,
  "Error reports": Icons.CircleAlert,
  PDF: Icons.FileTextIcon,
  OCR: Icons.ScanIcon,
  Geocoding: Icons.MapPinIcon,
  SMS: Icons.MessageSquareIcon,
  "Upload scanning": Icons.ShieldCheckIcon,
  "Public assets": Icons.GlobeIcon
}

/**
 * The page that shows more about a service.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const checkPages: Readonly<Record<string, Page>> = {
  Database: "database",
  Inbox: "inbox",
  Cache: "cache",
  Search: "search",
  "Error reports": "errors"
}
