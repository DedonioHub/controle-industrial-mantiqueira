import { createContext, useContext, useCallback, useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
export const DraftScope=createContext('')

/**
 * Persists unfinished form data in this browser so it survives navigation
 * between application modules, refreshes, and other tabs on the same origin.
 */
export function usePersistentDraft<T>(key: string, initialValue: T): [T, Dispatch<SetStateAction<T>>] {
  const storageKey = 'mantiqueira-industrial:draft:' + useContext(DraftScope) + key

  const [value, setValue] = useState<T>(() => {
    if (typeof window === 'undefined') return initialValue
    try {
      const saved = window.localStorage.getItem(storageKey)
      return saved === null ? initialValue : JSON.parse(saved) as T
    } catch {
      return initialValue
    }
  })

  const valueRef = useRef(value)
  valueRef.current = value

  const setPersistentValue = useCallback<Dispatch<SetStateAction<T>>>((update) => {
    const next = typeof update === 'function'
      ? (update as (previous: T) => T)(valueRef.current)
      : update
    valueRef.current = next
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // Keep the form usable if storage is unavailable or full.
    }
    setValue(next)
  }, [storageKey])

  useEffect(() => {
    function syncFromAnotherTab(event: StorageEvent) {
      if (event.key !== storageKey || event.newValue === null) return
      try {
        const next=JSON.parse(event.newValue) as T
        valueRef.current=next
        setValue(next)
      } catch {
        // Ignore malformed data written by another browser tab.
      }
    }
    window.addEventListener('storage', syncFromAnotherTab)
    return () => window.removeEventListener('storage', syncFromAnotherTab)
  }, [storageKey])

  return [value, setPersistentValue]
}
