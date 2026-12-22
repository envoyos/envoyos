/**
 * Local share scenarios without live credentials. Each scenario hands a fixed screen state to the live screen.
 * @stability unstable
 * @since 0.0.1
 */
import { PreviewPanel } from "@envoyos/react-host/Preview"
import { useEffect, useState } from "react"

import type { ShareActions } from "../features/share/hooks/useShareState.ts"
import { scanLimit, uploadFailure } from "../features/share/model/presentation.ts"
import { type Grant, idleUpload, Item, type Progress, ShareState, Upload } from "../features/share/model/shareState.ts"
import { ShareScreen } from "../features/share/screens/ShareScreen.tsx"
import { scenarios } from "./scenarios.ts"

const notes = `Release checklist

Review the release checklist before Friday.

1. Check the onboarding flow on mobile.
2. Confirm the support links in the welcome email.
3. Send the final release notes to the team.`

const sample = (text: string) => "data:text/plain;charset=utf-8," + encodeURIComponent(text)

const grant = (actions: Grant["actions"], fields: Partial<Grant> = {}): Grant => ({
  session: "preview",
  actions,
  ...fields
})

const file = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Project notes.txt",
  bytes: new Blob([notes]).size,
  mediaType: "text/plain"
}

const ready = (actions: Grant["actions"], item: Item, fields?: Partial<Grant>) =>
  ShareState.Ready({ grant: grant(actions, fields), item, loading: false })

const drop = grant(["upload"], { drop: true, dropId: "00000000-0000-4000-8000-000000000002" })

const collection = (entries: ReadonlyArray<{ name: string; text: string }>) =>
  ready(
    ["preview", "download"],
    Item.Collection({ entries: entries.map(({ name, text }) => ({ name, href: sample(text) })) }),
    {
      collectionId: "00000000-0000-4000-8000-000000000003"
    }
  )

const uploading: Progress = { phase: "uploading", transferred: 64, total: 100 }

const states: Record<keyof typeof scenarios, ShareState> = {
  share: ShareState.NeedsPassphrase({ attempts: 0 }),
  file: ready(["preview", "download"], Item.File({ file, text: notes }), { file }),
  text: ready(["preview", "download"], Item.Text({ content: "Meet at the north entrance at 10." })),
  document: ready(
    ["preview", "comment"],
    Item.Document({
      view: {
        revision: "a".repeat(64),
        title: "Trip itinerary",
        content:
          "Meet at the station at 10. We’ll take the train to the coast.\n\nBring a light jacket for the walk back along the beach."
      }
    }),
    { document: true }
  ),
  collection: collection([
    { name: "Project notes.txt", text: notes },
    { name: "Agenda.txt", text: "Review the release checklist." },
    { name: "Contacts.txt", text: "Contact the project owner for an invitation." }
  ]),
  empty: collection([]),
  drop: ShareState.Ready({ grant: drop, item: Item.Drop(), loading: false }),
  uploading: ShareState.Uploading({ grant: drop, progress: uploading }),
  unscannable: ShareState.Ready({ grant: drop, item: Item.Drop(), loading: false }),
  upload: ready(["upload"], Item.Text({})),
  expired: ShareState.Expired(),
  retry: ShareState.Unverified({
    grant: grant(["preview", "download"], { file }),
    item: Item.File({ file, text: notes })
  })
}

const open = (next: string) => location.assign("?preview=" + next)

/**
 * Render a scenario's state. Actions stay in the browser: nothing is sent.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Preview({ scenario }: { scenario: string }) {
  const [state, setState] = useState(states[scenario as keyof typeof scenarios] ?? states.share)
  const [notice, setNotice] = useState<string | undefined>(
    scenario === "unscannable" ? uploadFailure("PayloadTooLarge") : undefined
  )
  // The file the simulated upload is sending. The `uploading` scenario starts without one, so it holds still.
  const [sending, setSending] = useState<File>()
  const [cleared, setCleared] = useState(false)
  const upload = state._tag === "Uploading"
    ? Upload.Running({ progress: state.progress })
    : state._tag === "UploadPaused"
    ? Upload.Paused({ progress: state.progress })
    : cleared
    ? Upload.Idle({ discard: false, resume: false, cleared })
    : idleUpload

  useEffect(() => {
    if (!sending || state._tag !== "Uploading") return

    const timer = window.setTimeout(() => {
      const { grant, progress } = state
      const transferred = progress.transferred + 4

      if (transferred < progress.total) {
        return setState(ShareState.Uploading({ grant, progress: { ...progress, transferred } }))
      }

      setSending(undefined)
      setCleared(true)
      setState(ShareState.Ready({ grant, item: Item.Drop(), loading: false }))
      // The preview scans every file, as an installation with a scanner configured does.
      setNotice(sending.size > scanLimit ? uploadFailure("PayloadTooLarge") : "Preview complete. No file was sent.")
    }, 150)

    return () => window.clearTimeout(timer)
  }, [sending, state])
  const sent = (content: string) => {
    setNotice(content ? "Preview only. Nothing was sent." : undefined)
    return Promise.resolve(!!content)
  }

  const actions: ShareActions = {
    open: () => open("file"),
    retryPreview: () => open(scenario),
    verify: () => open("file"),
    download: () => {
      const link = document.createElement("a")

      link.href = sample("item" in state && state.item._tag === "Text" ? state.item.content ?? "" : "")
      link.download = "shared.txt"
      link.click()
    },
    sendText: sent,
    comment: sent,
    chooseFile: () => setNotice(undefined),
    sendFile: (file) => {
      if (!("grant" in state)) return

      setSending(file)
      setCleared(false)
      setNotice(undefined)
      setState(ShareState.Uploading({
        grant: state.grant,
        progress: state._tag === "UploadPaused" ? state.progress : { phase: "uploading", transferred: 0, total: 100 }
      }))
    },
    pause: () => {
      if (state._tag === "Uploading") {
        setState(ShareState.UploadPaused({ grant: state.grant, progress: state.progress }))
      }
    },
    discard: () => open("drop")
  }

  return (
    <>
      <ShareScreen
        key={scenario}
        state={state}
        upload={upload}
        notice={notice}
        busy={upload._tag === "Running"}
        concealed={false}
        actions={actions}
        links={{
          fileHref: () => sample(notes),
          signIn: "?preview=share",
          onSignIn: () => setNotice("You can open this sample without signing in."),
          example: scenario === "uploading" ? new File([notes], "Project notes.txt") : undefined
        }}
      />
      <PreviewPanel app="Share" scenarios={scenarios} state={scenario} />
    </>
  )
}
