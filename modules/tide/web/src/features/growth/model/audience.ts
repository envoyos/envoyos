// Who an account's audience is, from X's analytics: where they are, their age, gender, network and app, each as a
// ranked list with its share.
import type { Audience } from "@envoyos/tide-domain/results/Results"

export type AudienceDimension = "country" | "age" | "gender" | "network" | "app"

/** The breakdowns the audience card offers, in its order, with their tabs' names. */
export const AUDIENCE_DIMENSIONS: ReadonlyArray<readonly [AudienceDimension, string]> = [
  ["country", "Country"],
  ["age", "Age"],
  ["gender", "Gender"],
  ["network", "Following"],
  ["app", "App"]
]

const regions = new Intl.DisplayNames(["en"], { type: "region" })
const VALUES: Readonly<Record<string, string>> = {
  Male: "Men",
  Female: "Women",
  AgeOver65: "65+",
  female: "Women",
  male: "Men",
  unknown: "Not said",
  followers: "Followers",
  nonFollowers: "Not following",
  inNetwork: "Followers",
  outOfNetwork: "Not following"
}

export interface AudienceShare {
  readonly key: string
  readonly label: string
  readonly count: number
  /** 0 to 100. */
  readonly percent: number
}

/** One breakdown, largest first, `limit` at most; each with its share of the breakdown's whole. */
export const sharesOf = (audience: Audience, dimension: AudienceDimension, limit = 6): ReadonlyArray<AudienceShare> => {
  const rows = audience.breakdown.filter((row) => row.dimension === dimension)
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  const ordered = rows.toSorted((a, b) => b.count - a.count)
  const shown = dimension === "age" ? ordered : ordered.slice(0, limit)
  if (shown.length < rows.length) {
    shown.push({
      dimension,
      value: "Other",
      count: ordered.slice(limit).reduce((sum, row) => sum + row.count, 0)
    })
  }
  return shown
    .map((row) => ({
      key: row.value,
      label: dimension === "country" && /^[A-Z]{2}$/.test(row.value) ?
        regions.of(row.value) ?? row.value :
        dimension === "app" && /^\d+$/.test(row.value) ?
        (row.value === "0" ? "Unknown" : `App ${row.value}`) :
        VALUES[row.value] ?? row.value.replace(/^Age(\d+)to(\d+)$/i, "$1–$2"),
      count: row.count,
      percent: total === 0 ? 0 : (row.count / total) * 100
    }))
}

/** The breakdowns the audience has any rows of, in the card's order. */
export const dimensionsOf = (audience: Audience): ReadonlyArray<readonly [AudienceDimension, string]> =>
  AUDIENCE_DIMENSIONS.filter(([dimension]) => audience.breakdown.some((row) => row.dimension === dimension))
