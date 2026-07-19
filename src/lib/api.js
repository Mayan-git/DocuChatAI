import { auth } from '@/lib/firebase'

async function authHeader() {
  const token = auth.currentUser ? await auth.currentUser.getIdToken() : null
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function parseError(res) {
  try {
    const data = await res.json()
    return data.error || res.statusText
  } catch {
    return res.statusText
  }
}

export async function apiGet(path) {
  const res = await fetch(path, { headers: await authHeader() })
  if (!res.ok) throw new Error(await parseError(res))
  return res.json()
}

export async function apiPost(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await parseError(res))
  return res.json()
}

export async function apiDelete(path) {
  const res = await fetch(path, { method: 'DELETE', headers: await authHeader() })
  if (!res.ok) throw new Error(await parseError(res))
}

/**
 * Consumes a text/event-stream response from POST /api/chat/:documentId.
 * Calls the matching handler for each SSE event: `sources`, `token`, `done`, `error`.
 */
export async function streamChat(documentId, question, handlers) {
  const res = await fetch(`/api/chat/${documentId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify({ question }),
  })

  if (!res.ok || !res.body) {
    const message = await parseError(res)
    handlers.onError?.(message)
    return
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    let boundary
    while ((boundary = buffer.indexOf('\n\n')) !== -1) {
      const rawEvent = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)

      const eventMatch = rawEvent.match(/^event: (.+)$/m)
      const dataMatch = rawEvent.match(/^data: (.+)$/m)
      if (!eventMatch || !dataMatch) continue

      const eventName = eventMatch[1].trim()
      const payload = JSON.parse(dataMatch[1])

      if (eventName === 'sources') handlers.onSources?.(payload.sources)
      if (eventName === 'token') handlers.onToken?.(payload.text)
      if (eventName === 'done') handlers.onDone?.(payload)
      if (eventName === 'error') handlers.onError?.(payload.message)
    }
  }
}
