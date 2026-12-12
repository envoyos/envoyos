// The relay's side of the hook's channel, in the test page: offers the port as the relay does, and hands over what
// arrives on it, in order.
import type { PageRecord } from "../../src/capture/PageRecord.ts"
import { CHANNEL_KEY } from "../../src/page/Channel.ts"

export const openRelay = (page: Window) => {
  const channel = new MessageChannel()
  const arrived: Array<PageRecord> = []
  const waiting: Array<(record: PageRecord) => void> = []
  channel.port1.onmessage = (event: MessageEvent<PageRecord>) => {
    const resolve = waiting.shift()
    if (resolve === undefined) arrived.push(event.data)
    else resolve(event.data)
  }
  page.postMessage({ [CHANNEL_KEY]: true }, page.location.origin, [channel.port2])

  const next = () =>
    new Promise<PageRecord>((resolve) => {
      const record = arrived.shift()
      if (record === undefined) waiting.push(resolve)
      else resolve(record)
    })

  return {
    /** The next record of `kind`, skipping any other kind (the hook records pages opened as it goes). */
    next: async <K extends PageRecord["kind"]>(kind: K): Promise<Extract<PageRecord, { kind: K }>> => {
      for (;;) {
        const record = await next()
        if (record.kind === kind) return record as Extract<PageRecord, { kind: K }>
      }
    }
  }
}
