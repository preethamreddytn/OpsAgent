import { useCallback, useEffect, useRef, useState } from 'react'

export function usePolling(loader, interval = 7000) {
  const loaderRef = useRef(loader)
  const runningRef = useRef(false)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)

  useEffect(() => {
    loaderRef.current = loader
  }, [loader])

  const refresh = useCallback(async () => {
    if (runningRef.current) return
    runningRef.current = true
    try {
      const result = await loaderRef.current()
      setData(result)
      setError(null)
      setLastUpdated(new Date())
    } catch (requestError) {
      setError(requestError)
    } finally {
      runningRef.current = false
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    let timeoutId
    const poll = async () => {
      if (!active) return
      await refresh()
      if (active) timeoutId = window.setTimeout(poll, interval)
    }
    poll()
    return () => {
      active = false
      window.clearTimeout(timeoutId)
    }
  }, [interval, refresh])

  return { data, loading, error, lastUpdated, refresh }
}
