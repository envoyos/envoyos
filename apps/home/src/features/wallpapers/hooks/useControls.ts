/**
 * The owner's values for a wallpaper's controls. The desktop player reads them, so this stays apart from the editor
 * that changes them.
 * @stability unstable
 * @since 0.0.1
 */
import { controls } from "@envoyos/protocol/Wallpaper"
import { usePreference } from "@envoyos/react/Access"
import { Schema } from "effect"
import { useMemo } from "react"

import type { Artwork } from "../model/storage.ts"

const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Boolean, Schema.Finite])))
)

/** @internal */
export function useControls(item: Artwork | undefined) {
  const [saved, save] = usePreference("home.controls." + (item?.id ?? "builtin"), "{}", "json")
  const settings = item?.manifest.settings
  const values = useMemo(() => {
    const parsed = decode(saved)

    return controls(settings, parsed._tag === "Some" ? parsed.value : {})
  }, [saved, settings])

  return { values, save }
}
