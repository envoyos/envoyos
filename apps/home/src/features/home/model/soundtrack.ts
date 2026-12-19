/**
 * Sound cues follow each wallpaper’s animation clock.
 * @stability unstable
 * @since 0.0.1
 */
import type { Track } from "@envoyos/protocol/Wallpaper"

import birds from "../../../wallpapers/birds.mp3"
import stream from "../../../wallpapers/brook.mp3"
import cows from "../../../wallpapers/cowbells.mp3"
import bell from "../../../wallpapers/crossing-bell.mp3"
import music from "../../../wallpapers/summer.mp3"
import surf from "../../../wallpapers/surf.mp3"
import train from "../../../wallpapers/train.mp3"

const alpine: ReadonlyArray<Track> = [
  { label: "Stream", entry: stream, volume: .42, at: 0, loop: true },
  { label: "Cows", entry: cows, volume: .38, at: 2, repeat: 31, loop: false },
  { label: "Birds", entry: birds, volume: .36, at: 8, repeat: 47, loop: false }
]

const kamakura: ReadonlyArray<Track> = [
  { label: "Train", entry: train, volume: .65, at: 9, repeat: 180, loop: false },
  { label: "Crossing bell", entry: bell, volume: .38, at: 2, repeat: 180, loop: false },
  { label: "Birds", entry: birds, volume: .48, at: 22, repeat: 41, loop: false },
  { label: "Surf", entry: surf, volume: .32, at: 0, loop: true },
  { label: "Music", entry: music, volume: 0, at: 0, loop: true }
]

const quiet: ReadonlyArray<Track> = []

/** @internal */
export function soundtrack(id: string | undefined): ReadonlyArray<Track> {
  if (id === "alpine") return alpine

  return id === "garden" ? kamakura : quiet
}
