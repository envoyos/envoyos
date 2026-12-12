// The hook's entry: runs in X's page at document_start (MAIN world).
import { installHook } from "./page/Hook.ts"

installHook(window)
