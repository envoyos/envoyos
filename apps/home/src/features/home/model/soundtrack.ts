/**
 * Sound cues follow each wallpaper’s animation clock.
 * @stability unstable
 * @since 0.0.1
 */
import type { Track } from "@envoyos/protocol/Wallpaper"

const kamakura: ReadonlyArray<Track> = [
  { label: "Train", entry: "train.mp3", volume: .65, at: 9, repeat: 180, loop: false },
  { label: "Crossing bell", entry: "crossing-bell.mp3", volume: .38, at: 2, repeat: 180, loop: false },
  { label: "Birds", entry: "birds.mp3", volume: .48, at: 22, repeat: 41, loop: false },
  { label: "Surf", entry: "surf.mp3", volume: .32, at: 0, loop: true },
  { label: "Music", entry: "summer.mp3", volume: 0, at: 0, loop: true }
]

const quiet: ReadonlyArray<Track> = []

/** @internal */
export function soundtrack(id: string | undefined): ReadonlyArray<Track> {
  return id === "garden" ? kamakura : quiet
}
