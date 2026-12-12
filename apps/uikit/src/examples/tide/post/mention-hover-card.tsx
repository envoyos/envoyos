import { type ComponentType, createContext, type ReactNode, use, useCallback } from "react"

import { HoverCardTrigger } from "@ui-sdk/react/hover-card"
import { ArrowUpRightIcon, UsersIcon } from "lucide-react"
import { XUserId } from "../../domain/Ids.ts"
import { XUser } from "../../domain/x/XUser.ts"

import { Avatar } from "@envoyos/ui/avatar"
import { buttonVariants } from "@envoyos/ui/button"
import { HoverCard, HoverCardContent } from "@envoyos/ui/hover-card"
import { cn } from "@envoyos/ui/lib/cn"
import { Skeleton } from "@envoyos/ui/skeleton"
import { ProfilePreview, profileUrl } from "./profile-hover-card.tsx"

/**
 * Who a mentioned handle is, as far as tide knows: still reading, a captured person, or someone it hasn't seen.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export type MentionPerson =
  | { readonly _tag: "Loading" }
  | { readonly _tag: "Known"; readonly user: XUser }
  | { readonly _tag: "Unknown" }

/**
 * How the app finds the people mentions name, given to every post's text through `MentionPeopleProvider`.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface MentionPeople {
  /** Reads who `handle` is (mounted only while its card is open) and renders `children` with it. */
  readonly Lookup: ComponentType<{
    readonly handle: string
    readonly children: (person: MentionPerson) => ReactNode
  }>
  /** A link to the person's page in tide. */
  readonly PersonLink: ComponentType<{
    readonly handle: string
    readonly className?: string
    readonly children: ReactNode
  }>
}

const MentionPeopleContext = createContext<MentionPeople | null>(null)

/**
 * Lets mentions in post text show who they name. Without it, a mention's card has only the handle and X.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function MentionPeopleProvider(
  { people, children }: { readonly people: MentionPeople; readonly children: ReactNode }
) {
  return <MentionPeopleContext value={people}>{children}</MentionPeopleContext>
}

// The shape the card holds while the person loads: a profile without a banner, as most are.
const SAMPLE = new XUser({
  id: XUserId.make("1"),
  handle: "someone_on_x",
  name: "Someone on X",
  bio: "A line or two about who they are and what they post about, long enough to wrap.",
  location: null,
  website: null,
  avatarUrl: null,
  bannerUrl: null,
  verified: false,
  verifiedType: null,
  protected: false,
  joinedAt: null,
  followers: 1200,
  following: 300,
  posts: 0,
  likes: null,
  pinnedPostIds: []
})

const renderSample = (user: XUser) => <ProfilePreview user={user} />

const FOOTER_LINK = cn(buttonVariants({ variant: "secondary", size: "sm" }), "flex-1")

function InTide({ handle }: { readonly handle: string }) {
  const people = use(MentionPeopleContext)
  if (people === null) return null
  return (
    <people.PersonLink handle={handle} className={FOOTER_LINK}>
      <UsersIcon aria-hidden="true" />
      Open in tide
    </people.PersonLink>
  )
}

/** A mention tide has no profile for: the handle, and X to see who it is. */
function Unseen({ handle }: { readonly handle: string }) {
  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={handle} size="lg" />
        <div className="flex min-w-0 flex-col">
          <p className="truncate text-[15px] leading-5 font-bold text-fg">@{handle}</p>
          <p className="text-[13px] leading-[18px] text-fg-muted">tide hasn't seen their profile yet.</p>
        </div>
      </div>
      <a href={profileUrl({ handle })} target="_blank" rel="noreferrer" className={FOOTER_LINK}>
        <ArrowUpRightIcon aria-hidden="true" />
        Open on X
      </a>
    </div>
  )
}

function MentionCard({ handle }: { readonly handle: string }) {
  const people = use(MentionPeopleContext)
  const render = useCallback((person: MentionPerson) => {
    if (person._tag === "Unknown") return <Unseen handle={handle} />
    const user = person._tag === "Known" ? person.user : undefined
    return (
      <>
        <Skeleton data={user} sample={SAMPLE} label="Loading the profile">{renderSample}</Skeleton>
        {user === undefined ? null : (
          <div className="flex px-4 pb-4">
            <InTide handle={user.handle} />
          </div>
        )}
      </>
    )
  }, [handle])
  if (people === null) return <Unseen handle={handle} />
  return <people.Lookup handle={handle}>{render}</people.Lookup>
}

/**
 * A mention in a post's text (`@handle`), linked to the profile on X, that shows who it names while the pointer
 * rests on it or focus stays on it: the same card as an author's when tide captured them (read only once the card
 * opens, holding its shape while it loads), with a way to their page in tide; otherwise the handle and X.
 */
export function MentionHoverCard(
  { handle, className, children }: {
    readonly handle: string
    readonly className?: string
    readonly children: ReactNode
  }
) {
  return (
    <HoverCard>
      <HoverCardTrigger
        href={profileUrl({ handle })}
        target="_blank"
        rel="noreferrer"
        className={cn("outline-none focus-ring", className)}
      >
        {children}
      </HoverCardTrigger>
      <HoverCardContent side="bottom" align="start" className="w-[300px] overflow-hidden p-0">
        <MentionCard handle={handle} />
      </HoverCardContent>
    </HoverCard>
  )
}
