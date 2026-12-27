/**
 * The open record's name in the page header.
 * @stability unstable
 * @since 0.0.1
 */
import { useLayoutEffect } from "react"

import { useScreen } from "./useScreen.ts"

/**
 * Show `name` after the page in the header's breadcrumb, with a way back to the list, while the caller is mounted.
 * Pass `undefined` for a record that opens beside its list.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useRecordName(name: string | undefined) {
  const { nameRecord } = useScreen()

  useLayoutEffect(() => {
    nameRecord(name)

    return () => nameRecord(undefined)
  }, [name, nameRecord])
}
