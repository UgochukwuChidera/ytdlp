import { ref, shallowRef } from 'vue'
import { api } from '../lib/api'

// Module state, so a lookup survives moving between tabs.
const input = ref('')
const loading = ref(false)
const error = ref('')
const result = shallowRef(null)
// The playlist someone opened a single video from, so they can go back to it.
const previous = shallowRef(null)
let controller = null

async function lookup(url, { playlist = false, keepPrevious = false } = {}) {
  const target = url.trim()
  if (!target) return
  controller?.abort()
  controller = new AbortController()
  const { signal } = controller
  previous.value = keepPrevious ? result.value : null
  input.value = target
  loading.value = true
  error.value = ''
  result.value = null
  try {
    const data = await api(`/api/lookup?url=${encodeURIComponent(target)}${playlist ? '&playlist=1' : ''}`, { signal })
    result.value = { ...data, query: target }
    loading.value = false
  } catch (e) {
    if (signal.aborted) return
    error.value = e.message
    loading.value = false
  }
}

function back() {
  controller?.abort()
  result.value = previous.value
  previous.value = null
  input.value = result.value?.query || ''
  loading.value = false
  error.value = ''
}

export function useLookup() {
  return { input, loading, error, result, previous, lookup, back }
}
