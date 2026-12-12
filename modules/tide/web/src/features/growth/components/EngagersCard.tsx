import { PostStory } from "@envoyos/tide-domain/results/Results"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { PersonRow } from "@envoyos/tide-ui/tide/results/person-row"
import { HeartIcon } from "lucide-react"
import { useCallback } from "react"
import { CardEmpty } from "../../../components/CardEmpty.tsx"
import { DataCard } from "../../../components/DataCard.tsx"
import { samplePerson } from "../../../lib/samplePeople.ts"
import { SAMPLE_POST } from "../../../lib/samples.ts"
import { sinceWords } from "../model/story.ts"

const ICON = <HeartIcon />

const KIND: Readonly<Record<string, string>> = {
  like: "Liked",
  repost: "Reposted",
  reply: "Replied",
  quote: "Quoted",
  bookmark: "Saved",
  follow: "Followed"
}

// The shape the skeleton is measured from.
const SAMPLE = new PostStory({
  card: SAMPLE_POST,
  analytics: [],
  metrics: [],
  engagers: [0, 1, 2].map((index) => ({ person: samplePerson(index), kind: "like", at: SAMPLE_POST.post.createdAt }))
})

/** The people X's notifications showed engaging with the post: what each did, and how long after it went out. */
export function EngagersCard({ story }: { readonly story: PostStory | undefined }) {
  const render = useCallback((shown: PostStory) => {
    if (shown.engagers.length === 0) {
      return <CardEmpty icon={ICON} title="Who engaged shows up from your notifications" />
    }
    const posted = shown.card.post.createdAt.epochMilliseconds
    return (
      <ul className="-mx-2 flex flex-col">
        {shown.engagers.map((engager) => (
          <li key={`${engager.person.id}-${engager.kind}`}>
            <PersonRow
              person={engager.person}
              href={`/people/${engager.person.handle}`}
              trailing={`${KIND[engager.kind] ?? engager.kind}, ${
                sinceWords(engager.at.epochMilliseconds - posted)
              } in`}
            />
          </li>
        ))}
      </ul>
    )
  }, [])
  return (
    <DataCard title="Who engaged">
      <Skeleton data={story} sample={SAMPLE} label="Loading who engaged">{render}</Skeleton>
    </DataCard>
  )
}
