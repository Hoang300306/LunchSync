import { useCallback, useEffect, useRef, useState } from 'react'

export async function request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api' + path, {
    method,
    signal,
    credentials: 'include',
    cache: 'no-store',
    headers: body === undefined || body instanceof FormData ? {} : { 'Content-Type': 'application/json' },
    body: body instanceof FormData ? body : JSON.stringify(body),
  })
  if (response.status === 204) return undefined as T
  const result = await response.json().catch(() => {
    throw new Error('Không đọc được phản hồi từ máy chủ. Vui lòng thử lại.')
  })
  if (!response.ok) {
    const message = Array.isArray(result?.message) ? result.message.join(' ') : result?.message
    throw new Error(message || 'Thao tác chưa thành công. Vui lòng thử lại.')
  }
  return result
}

function errorMessage(error: unknown) {
  if (error instanceof TypeError) return 'Không kết nối được với máy chủ. Hãy kiểm tra mạng.'
  return error instanceof Error ? error.message : 'Đã xảy ra lỗi. Vui lòng thử lại.'
}

// Never show another room's data while the next request is in flight.
export function useResource<T>(path: string | null, revision = 0) {
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>()
  const [nonce, setNonce] = useState(0)
  const refresh = useCallback(() => setNonce((n) => n + 1), [])
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    request<T>(path, 'GET', undefined, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ path, data })
      },
      (error) => {
        if (!controller.signal.aborted) setState({ path, error: errorMessage(error) })
      },
    )
    return () => controller.abort()
  }, [path, revision, nonce])
  return { ...(state?.path === path ? state : {}), refresh }
}

export function useAction() {
  const locked = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (action: () => Promise<unknown>) => {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  return { run, busy, error }
}
