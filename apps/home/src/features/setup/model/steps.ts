/**
 * The setup's screens in Home, from the owner's account to the last look.
 * @stability unstable
 * @since 0.0.1
 */
import { type PageId, type SetupPage, setupPages } from "@envoyos/react-host/setup/SetupModel"

/**
 * The screens of the page after the account, as the address names them.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ScreenId = PageId | "finish"

/**
 * Those screens in order.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const screens: ReadonlyArray<ScreenId> = [...setupPages.map((page) => page.id), "finish"]

/**
 * The screen an address names, if it names one.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const screenIn = (search: string) => {
  const step = new URLSearchParams(search).get("step")

  return screens.find((screen) => screen === step)
}

/**
 * The step page behind a screen, or nothing for the last one.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const pageOf = (screen: ScreenId): SetupPage | undefined => setupPages.find((page) => page.id === screen)
