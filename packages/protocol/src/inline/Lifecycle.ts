/**
 * Playback clock and the `wallpaper` or `widget` global inside the sandboxed player frame. `WallpaperFrame`
 * serializes {@link installPlayer} with its source text, so the function must reference nothing outside its body.
 *
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Playback state the host sends to the player on mount and on every change.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PlayerOptions {
  readonly settings: Record<string, unknown>
  readonly images?: ReadonlyArray<string>
  readonly dark: boolean
  readonly paused: boolean
  readonly speed: number
  readonly fps: number
  readonly size?: unknown
}

/**
 * Defines the frozen `wallpaper` or `widget` global and takes over `requestAnimationFrame`, SVG, CSS and media
 * timing, so package code advances only at the chosen frame rate and speed and stops while paused.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function installPlayer(initial: PlayerOptions, asset: (name: string) => string) {
  let options = initial
  const listeners = new EventTarget()

  const subscribe = (type: string) => (fn: (detail: unknown) => void) => {
    const notify = (event: Event) => fn(event instanceof CustomEvent ? event.detail : undefined)
    listeners.addEventListener(type, notify)

    return () => listeners.removeEventListener(type, notify)
  }

  const emit = (type: string, detail?: unknown) => listeners.dispatchEvent(new CustomEvent(type, { detail }))

  const wallpaper = Object.freeze({
    get settings() {
      return options.settings
    },
    get theme() {
      return options.dark ? "dark" : "light"
    },
    get paused() {
      return options.paused
    },
    get speed() {
      return options.speed
    },
    get size() {
      return options.size
    },
    onResize: subscribe("resize"),
    get fps() {
      return options.fps
    },
    onSettingsChange: subscribe("settings"),
    onThemeChange: subscribe("theme"),
    onPause: subscribe("pause"),
    onResume: subscribe("resume"),
    asset
  })
  Object.defineProperty(window, options.size ? "widget" : "wallpaper", { value: wallpaper })
  Object.freeze(options.settings)

  const request = window.requestAnimationFrame.bind(window)
  const cancel = window.cancelAnimationFrame.bind(window)
  const callbacks = new Map<number, FrameRequestCallback>()
  const animations = new Map<Animation, number>()
  const suspended = new WeakSet<HTMLMediaElement>()
  let token = 0, frame = 0, elapsed = 0, last = 0, next = 0
  let roots: Array<SVGSVGElement> = []

  function schedule() {
    if (!frame && !options.paused && (callbacks.size || roots.length || animations.size)) frame = request(tick)
  }

  function tick(now: number) {
    frame = 0
    if (options.paused) return

    if (now >= next - 1) {
      const interval = 1000 / Math.max(1, Math.min(60, options.fps))
      next = !next || now > next + interval ? now + interval : next + interval
      if (last) elapsed += (now - last) * options.speed / 100
      last = now
      for (const root of roots) root.setCurrentTime(elapsed / 1000)
      for (const [animation, start] of animations) {
        if (animation.playState === "idle" || !animation.effect) {
          animations.delete(animation)
        } else if (elapsed - start >= Number(animation.effect.getComputedTiming().endTime)) {
          animation.finish()
          animations.delete(animation)
        } else animation.currentTime = elapsed - start
      }

      // Callbacks requested during this frame run on the next one, so iterate over a snapshot of the keys.
      // oxlint-disable-next-line unicorn/no-useless-spread
      for (const id of [...callbacks.keys()]) {
        const callback = callbacks.get(id)
        callbacks.delete(id)
        if (callback) callback(elapsed)
      }
    }
    schedule()
  }

  window.requestAnimationFrame = (callback) => {
    callbacks.set(++token, callback)
    schedule()

    return token
  }

  window.cancelAnimationFrame = (id) => callbacks.delete(id)

  function syncMedia(media: HTMLMediaElement) {
    media.muted = true
    media.playbackRate = options.speed / 100

    if (options.paused && !media.paused) {
      suspended.add(media)
      media.pause()
    } else if (!options.paused && suspended.delete(media)) {
      media.play().catch((error: unknown) => {
        if (!options.paused && media.isConnected) throw error
      })
    }
  }

  document.addEventListener("play", (event) => {
    if (event.target instanceof HTMLMediaElement) syncMedia(event.target)
  }, true)

  function sync() {
    for (const media of document.querySelectorAll<HTMLMediaElement>("video,audio")) syncMedia(media)

    roots = [...document.querySelectorAll("svg")].filter((svg) =>
      svg.querySelector("animate,animateTransform,animateMotion,set")
    )
    for (const root of roots) root.pauseAnimations()
    for (const animation of document.getAnimations()) {
      if (animation.playState !== "running" || animations.has(animation)) continue
      animations.set(animation, elapsed - Number(animation.currentTime ?? 0))
      animation.pause()
    }
    schedule()
  }

  document.addEventListener("animationstart", sync)
  document.addEventListener("transitionstart", sync)

  return {
    sync,
    update(nextOptions: PlayerOptions) {
      const previous = options
      options = nextOptions
      Object.freeze(options.settings)

      if (previous.paused !== options.paused) {
        cancel(frame)
        frame = last = next = 0
        emit(options.paused ? "pause" : "resume")
      }
      if (previous.size !== options.size) emit("resize", options.size)
      if (previous.dark !== options.dark) emit("theme", wallpaper.theme)

      const names = Object.keys(options.settings)
      if (
        previous.speed !== options.speed || previous.fps !== options.fps ||
        names.length !== Object.keys(previous.settings).length ||
        names.some((name) => previous.settings[name] !== options.settings[name])
      ) {
        emit("settings", options.settings)
      }

      sync()
    }
  }
}
