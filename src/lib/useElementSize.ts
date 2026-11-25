import { useLayoutEffect, useRef, useState } from 'react'

export type Size = { width: number; height: number }

/**
 * The size an element actually has, kept up to date.
 *
 * The map is drawn from this rather than from a fixed 1194 x 834, so the app
 * fits any iPad, a split-screen window and a desktop browser without a second
 * layout. Nothing else in the app needs to know the screen size.
 */
export function useElementSize<T extends HTMLElement>(): [
  React.RefObject<T | null>,
  Size,
] {
  const ref = useRef<T>(null)
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return

    const measure = () => {
      const box = element.getBoundingClientRect()
      setSize((previous) =>
        previous.width === box.width && previous.height === box.height
          ? previous
          : { width: box.width, height: box.height },
      )
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return [ref, size]
}
