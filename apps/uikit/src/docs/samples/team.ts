/**
 * Sample data for the component pages: a team with generated avatars, and the projects, payments and activity a
 * typical app shows.
 */

export interface Member {
  readonly name: string
  /** Handle; also seeds the avatar. */
  readonly username: string
  readonly role: string
  readonly email: string
  readonly status: "online" | "away" | "offline"
}

/**
 * A portrait drawn from the username, so the catalog makes no third-party requests and works offline.
 */
export const avatar = (username: string): string => {
  let hash = 0

  for (const character of username) {
    hash = (hash * 31 + character.charCodeAt(0)) % 360
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">`,
    `<rect width="96" height="96" fill="hsl(${hash} 55% 62%)"/>`,
    `<circle cx="48" cy="38" r="17" fill="hsl(${hash} 45% 88%)"/>`,
    `<ellipse cx="48" cy="92" rx="32" ry="28" fill="hsl(${hash} 45% 88%)"/>`,
    `</svg>`
  ].join("")

  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export const TEAM: ReadonlyArray<Member> = [
  { name: "shadcn", username: "shadcn", role: "Design engineer", email: "shadcn@example.com", status: "online" },
  { name: "Theo Browne", username: "t3dotgg", role: "Founder", email: "theo@example.com", status: "online" },
  { name: "Lee Robinson", username: "leerob", role: "Developer relations", email: "lee@example.com", status: "away" },
  { name: "Guillermo Rauch", username: "rauchg", role: "CEO", email: "guillermo@example.com", status: "online" },
  { name: "Dan Abramov", username: "gaearon", role: "Engineer", email: "dan@example.com", status: "offline" },
  {
    name: "Sindre Sorhus",
    username: "sindresorhus",
    role: "Open source",
    email: "sindre@example.com",
    status: "away"
  },
  { name: "Evan You", username: "yyx990803", role: "Framework author", email: "evan@example.com", status: "online" },
  { name: "Rich Harris", username: "Rich-Harris", role: "Engineer", email: "rich@example.com", status: "offline" },
  { name: "Kent C. Dodds", username: "kentcdodds", role: "Educator", email: "kent@example.com", status: "away" },
  {
    name: "Michael Arnaldi",
    username: "mikearnaldi",
    role: "Engineer",
    email: "michael@example.com",
    status: "online"
  },
  {
    name: "Emil Kowalski",
    username: "emilkowalski",
    role: "Design engineer",
    email: "emil@example.com",
    status: "online"
  },
  { name: "Paco Coursey", username: "pacocoursey", role: "Designer", email: "paco@example.com", status: "offline" },
  {
    name: "Tanner Linsley",
    username: "tannerlinsley",
    role: "Library author",
    email: "tanner@example.com",
    status: "away"
  }
]

export interface Project {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly owner: string
  readonly status: "active" | "paused" | "archived"
  readonly updated: string
  readonly members: number
}

export const PROJECTS: ReadonlyArray<Project> = [
  {
    id: "prj_1",
    name: "Website",
    description: "Marketing site and docs",
    owner: "leerob",
    status: "active",
    updated: "2h ago",
    members: 6
  },
  {
    id: "prj_2",
    name: "Mobile app",
    description: "iOS and Android",
    owner: "t3dotgg",
    status: "active",
    updated: "Yesterday",
    members: 4
  },
  {
    id: "prj_3",
    name: "Design system",
    description: "Tokens and components",
    owner: "shadcn",
    status: "active",
    updated: "3d ago",
    members: 8
  },
  {
    id: "prj_4",
    name: "Billing",
    description: "Plans, invoices and usage",
    owner: "rauchg",
    status: "paused",
    updated: "1w ago",
    members: 3
  },
  {
    id: "prj_5",
    name: "Analytics",
    description: "Events and dashboards",
    owner: "tannerlinsley",
    status: "active",
    updated: "5h ago",
    members: 5
  },
  {
    id: "prj_6",
    name: "Legacy API",
    description: "v1 endpoints",
    owner: "gaearon",
    status: "archived",
    updated: "Mar 2",
    members: 2
  }
]

export interface Payment {
  readonly id: string
  readonly customer: string
  readonly email: string
  readonly amount: number
  readonly status: "paid" | "pending" | "failed" | "refunded"
  readonly method: "card" | "bank" | "paypal"
  readonly date: string
}

export const PAYMENTS: ReadonlyArray<Payment> = [
  {
    id: "INV-1042",
    customer: "Acme Inc.",
    email: "billing@acme.com",
    amount: 1250,
    status: "paid",
    method: "card",
    date: "Dec 9"
  },
  {
    id: "INV-1041",
    customer: "Globex",
    email: "ap@globex.com",
    amount: 420,
    status: "pending",
    method: "bank",
    date: "Dec 8"
  },
  {
    id: "INV-1040",
    customer: "Initech",
    email: "finance@initech.com",
    amount: 89,
    status: "failed",
    method: "card",
    date: "Dec 7"
  },
  {
    id: "INV-1039",
    customer: "Umbrella",
    email: "pay@umbrella.com",
    amount: 3200,
    status: "paid",
    method: "paypal",
    date: "Dec 6"
  },
  {
    id: "INV-1038",
    customer: "Hooli",
    email: "billing@hooli.com",
    amount: 640,
    status: "refunded",
    method: "card",
    date: "Dec 4"
  },
  {
    id: "INV-1037",
    customer: "Stark Industries",
    email: "ap@stark.com",
    amount: 9800,
    status: "paid",
    method: "bank",
    date: "Dec 3"
  },
  {
    id: "INV-1036",
    customer: "Wayne Enterprises",
    email: "billing@wayne.com",
    amount: 2150,
    status: "pending",
    method: "card",
    date: "Dec 1"
  },
  {
    id: "INV-1035",
    customer: "Soylent",
    email: "pay@soylent.com",
    amount: 310,
    status: "paid",
    method: "card",
    date: "Nov 29"
  }
]

/** Monthly visitors and signups for chart demos. */
export const TRAFFIC: ReadonlyArray<{ readonly month: string; readonly visitors: number; readonly signups: number }> = [
  { month: "Jan", visitors: 18_200, signups: 640 },
  { month: "Feb", visitors: 21_400, signups: 720 },
  { month: "Mar", visitors: 19_800, signups: 690 },
  { month: "Apr", visitors: 24_900, signups: 910 },
  { month: "May", visitors: 28_300, signups: 1_040 },
  { month: "Jun", visitors: 26_700, signups: 980 },
  { month: "Jul", visitors: 31_500, signups: 1_210 },
  { month: "Aug", visitors: 34_800, signups: 1_330 },
  { month: "Sep", visitors: 33_100, signups: 1_280 },
  { month: "Oct", visitors: 38_600, signups: 1_470 },
  { month: "Nov", visitors: 41_200, signups: 1_590 },
  { month: "Dec", visitors: 44_900, signups: 1_720 }
]
