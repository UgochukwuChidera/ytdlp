// fetch wrapper: JSON in, JSON out, and the server's own message on failure.
export async function api(path, { method = 'GET', body, signal } = {}) {
  const res = await fetch(path, {
    method,
    signal,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => null)
  // A 404 that isn't JSON is Express saying it has no such route: the page was
  // rebuilt, but the server process is still running the previous code.
  if (res.status === 404 && data === null) {
    throw new Error('The server is running an older version than this page. Restart it and try again.')
  }
  if (!res.ok) throw new Error(data?.error || `Server returned ${res.status}`)
  return data ?? {}
}
