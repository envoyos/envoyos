// The hook (in X's page) and the relay (in the extension's isolated world) talk over a private MessagePort. The relay
// posts the port once, at document_start, before any of X's scripts run; the hook takes the first port it is offered
// and stops the message there, so the page never sees the port and can't send records through it.

/** The key of the one message that carries the port. */
export const CHANNEL_KEY = "tide:channel"

/** Whether `event` offers the channel: a message from this window carrying a port. */
export const isChannelOffer = (event: MessageEvent, page: Window): boolean =>
  event.source === page && typeof event.data === "object" && event.data !== null &&
  (event.data as Record<string, unknown>)[CHANNEL_KEY] === true && event.ports[0] !== undefined
