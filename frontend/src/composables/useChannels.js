import { computed, reactive, ref } from 'vue'

const PAGE_SIZE = 30

const channels = ref([])
const channelsLoading = ref(true)
const channelsLoaded = ref(false)
const subscribing = ref(false)
const selectedChannelId = ref(null)
const videoState = reactive({})

let eventSource = null
const optimistic = new Map()

export function nameFromChannelUrl(raw) {
  try {
    const url = new URL(String(raw).trim())
    const handle = url.pathname.match(/@([^/]+)/)
    if (handle) return decodeURIComponent(handle[1]).replace(/[-_]+/g, ' ').trim() || 'Channel'
    const id = url.pathname.match(/\/(?:channel|user|c)\/([^/]+)/)
    if (id) return `Channel ${id[1].slice(0, 12)}`
    const parts = url.pathname.split('/').filter(Boolean)
    if (parts.length) return decodeURIComponent(parts[parts.length - 1]).replace(/[-_]+/g, ' ').trim() || 'Channel'
    return url.hostname.replace(/^www\./, '')
  } catch {
    return 'New channel'
  }
}

function setChannels(next) {
  const list = Array.isArray(next) ? next : []
  const pending = [...optimistic.values()].filter(item => !list.some(channel => channel.id === item.id))
  channels.value = [...list, ...pending]
  channelsLoaded.value = true
}

async function fetchChannels(silent = false) {
  if (!silent || channels.value.length === 0) channelsLoading.value = true
  try {
    const res = await fetch('/api/channels')
    if (!res.ok) throw new Error(`Server returned ${res.status}`)
    const data = await res.json()
    setChannels(data.channels)
    return { ok: true }
  } catch (error) {
    console.error('Channels fetch error:', error)
    return { ok: false, error: error.message }
  } finally {
    channelsLoading.value = false
  }
}

function connectSSE() {
  if (eventSource || typeof EventSource === 'undefined') return

  eventSource = new EventSource('/api/channels/events')
  eventSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data)
      if ((data.type === 'init' || data.type === 'update') && Array.isArray(data.channels)) {
        setChannels(data.channels)
      } else if (Array.isArray(data)) {
        setChannels(data)
      }
    } catch (error) {
      console.error('Channels SSE parse error:', error)
    }
  }
  eventSource.onerror = () => {}
}

function disconnectSSE() {
  if (eventSource) {
    eventSource.close()
    eventSource = null
  }
}

function start() {
  connectSSE()
  fetchChannels(true)
}

function stop() {
  disconnectSSE()
}

async function subscribeChannel(url, name) {
  const id = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const pending = {
    id,
    url,
    name,
    metadataStatus: 'pending',
    subscriberCount: 0,
    videoCount: 0,
    createdAt: Date.now(),
    pending: true,
  }
  optimistic.set(id, pending)
  channels.value = [...channels.value, pending]
  subscribing.value = true

  try {
    const res = await fetch('/api/channels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Failed to subscribe')
    optimistic.delete(id)
    // The event stream often lists the new channel before this reply arrives (and
    // an existing link returns a channel already shown), so only add it if absent.
    const listed = channels.value.some(channel => channel.id === data.channel.id)
    channels.value = listed
      ? channels.value.filter(channel => channel.id !== id)
      : channels.value.map(channel => channel.id === id ? data.channel : channel)
    return { ok: true, channel: data.channel }
  } catch (error) {
    optimistic.delete(id)
    channels.value = channels.value.filter(channel => channel.id !== id)
    return { ok: false, error: error.message }
  } finally {
    subscribing.value = false
  }
}

async function unsubscribeChannel(id) {
  const res = await fetch(`/api/channels/${encodeURIComponent(id)}`, { method: 'DELETE' })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Failed to unsubscribe')
  channels.value = channels.value.filter(channel => channel.id !== id)
  delete videoState[id]
  if (selectedChannelId.value === id) selectedChannelId.value = null
  return { ok: true }
}

async function updateChannelDetails(id, updates) {
  const res = await fetch(`/api/channels/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Failed to update channel')
  channels.value = channels.value.map(channel => channel.id === id ? data.channel : channel)
  return { ok: true, channel: data.channel }
}

async function refreshChannel(id) {
  const res = await fetch(`/api/channels/${encodeURIComponent(id)}/refresh`, { method: 'POST' })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Failed to refresh channel')
  channels.value = channels.value.map(channel => channel.id === id ? data.channel : channel)
  return { ok: true, channel: data.channel }
}

function ensureVideoState(id) {
  if (!videoState[id]) {
    videoState[id] = {
      videos: [],
      offset: 0,
      hasMore: true,
      loading: false,
      loaded: false,
      error: '',
      type: 'all',
    }
  }
  return videoState[id]
}

function dedupeVideos(videos) {
  const seen = new Set()
  return videos.filter((video) => {
    const key = video.id || video.url
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

async function fetchVideos(id, reset) {
  const state = ensureVideoState(id)
  if (state.loading) return { ok: false, error: 'Loading' }

  state.loading = true
  state.error = ''
  const offset = reset ? 0 : state.offset
  const body = { offset, limit: PAGE_SIZE }
  if (state.type !== 'all') body.types = [state.type]

  try {
    const res = await fetch(`/api/channels/${encodeURIComponent(id)}/scrape`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Failed to load videos')
    const page = Array.isArray(data.results) ? data.results : []
    state.videos = reset ? dedupeVideos(page) : dedupeVideos([...state.videos, ...page])
    state.offset = Number.isFinite(data.nextOffset) ? data.nextOffset : offset + page.length
    state.hasMore = Boolean(data.hasMore)
    state.loaded = true
    return { ok: true }
  } catch (error) {
    state.error = error.message
    if (reset) state.videos = []
    return { ok: false, error: error.message }
  } finally {
    state.loading = false
  }
}

function selectChannel(id) {
  selectedChannelId.value = id
  const state = ensureVideoState(id)
  if (!state.loaded) return fetchVideos(id, true)
  return Promise.resolve({ ok: true })
}

function setVideoType(type) {
  const id = selectedChannelId.value
  if (!id) return Promise.resolve({ ok: false })
  const state = ensureVideoState(id)
  if (state.type === type) return Promise.resolve({ ok: true })
  state.type = type
  return fetchVideos(id, true)
}

function loadMoreVideos() {
  const id = selectedChannelId.value
  if (!id) return Promise.resolve({ ok: false })
  const state = ensureVideoState(id)
  if (!state.hasMore || state.loading) return Promise.resolve({ ok: true })
  return fetchVideos(id, false)
}

function reloadVideos() {
  const id = selectedChannelId.value
  if (!id) return Promise.resolve({ ok: false })
  return fetchVideos(id, true)
}

function clearSelected() {
  selectedChannelId.value = null
}

const selectedChannel = computed(() => channels.value.find(channel => channel.id === selectedChannelId.value) || null)

export function useChannels() {
  return {
    channels,
    channelsLoading,
    channelsLoaded,
    subscribing,
    selectedChannel,
    selectedChannelId,
    videoState,
    start,
    stop,
    fetchChannels,
    subscribeChannel,
    unsubscribeChannel,
    updateChannelDetails,
    refreshChannel,
    selectChannel,
    setVideoType,
    reloadVideos,
    loadMoreVideos,
    clearSelected,
    nameFromChannelUrl,
  }
}
