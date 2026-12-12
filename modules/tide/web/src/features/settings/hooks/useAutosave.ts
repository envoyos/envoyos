import { toast } from "@envoyos/tide-ui/toast"
import { useForm, useStore } from "@tanstack/react-form"
import { useCallback, useEffect, useRef, useState } from "react"

/** Keep the last edit while a request runs. Blur and route changes flush the debounce. */
export function useAutosave<A>(saved: A, save: (value: A) => Promise<string | null>, delay = 650) {
  const [draft, setDraft] = useState<{ value: A } | null>(null)
  const form = useForm({ defaultValues: draft ?? { value: saved } })
  const value = useStore(form.store, (state) => state.values.value)
  const [problem, setProblem] = useState<string | null>(null)
  const pending = useRef<(() => Promise<void>) | null>(null)
  const queue = useRef(Promise.resolve())
  const timer = useRef<number | undefined>(undefined)
  const revision = useRef(0)
  const mounted = useRef(true)
  const flush = useCallback(() => {
    window.clearTimeout(timer.current)
    const next = pending.current
    if (!next) return
    pending.current = null
    queue.current = queue.current.then(next)
  }, [])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      flush()
    }
  }, [flush])
  const change = useCallback((next: A) => {
    setDraft({ value: next })
    form.reset({ value: next })
    const version = ++revision.current
    setProblem(null)
    pending.current = async () => {
      const error = await save(next)
      if (version !== revision.current) return
      if (!mounted.current) {
        if (error) toast.error({ title: error })
        return
      }
      setProblem(error)
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, delay)
  }, [delay, flush, form, save])
  const retry = useCallback(() => {
    change(value)
    flush()
  }, [change, flush, value])
  return { value, change, flush, problem, retry }
}
