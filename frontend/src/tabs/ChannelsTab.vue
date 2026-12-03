<template>
  <main class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">Subscriptions</div>
        <h1>Subscriptions and batches.</h1>
        <p class="lede">Save channels, browse videos, shorts, and streams, then queue selected items together.</p>
      </div>
    </div>

    <section class="panel panel-pad">
      <div class="section-title">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M16 11a4 4 0 1 0-8 0m12 8a8 8 0 0 0-16 0" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        <h2 style="margin:0">Subscribed Channels</h2>
      </div>

      <div class="subscribe-bar">
        <input
          type="text"
          v-model="channelUrl"
          placeholder="https://www.youtube.com/@ChannelName"
          autocomplete="off"
          aria-label="Channel URL"
          :disabled="subscribing"
          @keyup.enter="subscribe"
        >
        <button class="btn btn-primary" type="button" @click="subscribe" :disabled="subscribing || !channelUrl.trim()">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right:4px"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          {{ subscribing ? 'Subscribing...' : 'Subscribe' }}
        </button>
      </div>

      <div v-if="channels.length > 0" class="channels-toolbar">
        <input
          type="text"
          v-model="channelSearch"
          placeholder="Search subscribed channels..."
          autocomplete="off"
          aria-label="Search subscribed channels"
        >
        <span class="search-count" aria-live="polite">{{ filteredChannels.length }} of {{ channels.length }}</span>
        <button v-if="channelSearch" class="btn btn-quiet btn-sm" type="button" @click="channelSearch = ''">Clear</button>
      </div>

      <div v-if="channelsLoading && channels.length === 0" class="loading-state">
        <div class="loader"></div>
        <p>Loading channels...</p>
        <div class="loading-skeleton" aria-hidden="true">
          <span v-for="n in 4" :key="`channel-skel-${n}`" class="skeleton" :style="{ width: `${90 - n * 9}%` }"></span>
        </div>
      </div>

      <div v-else-if="filteredChannels.length === 0" class="empty-state">
        <div class="empty-icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity:0.5"><path d="M16 11a4 4 0 1 0-8 0m12 8a8 8 0 0 0-16 0"/></svg>
        </div>
        <p class="empty-title">{{ channelSearch ? 'No matching channels' : 'No channels subscribed yet' }}</p>
        <p class="empty-copy">{{ channelSearch ? `Nothing matches "${channelSearch}".` : 'Enter a channel URL above to get started.' }}</p>
      </div>

      <div v-else class="channels-grid">
        <div
          v-for="(ch, idx) in filteredChannels"
          :key="ch.id"
          class="channel-card stagger-item"
          v-spotlight
          :style="{ '--stagger': Math.min(idx, 10) }"
          :class="{ pending: ch.pending, selected: selectedChannelId === ch.id, 'menu-open': openDropdown === ch.id }"
        >
          <div class="channel-avatar">
            <img v-if="ch.avatar" :src="ch.avatar" :alt="displayName(ch)" referrerpolicy="no-referrer">
            <div v-else class="channel-avatar-placeholder">{{ (displayName(ch) || '?')[0].toUpperCase() }}</div>
          </div>
          <div class="channel-info" @click="selectChannel(ch)">
            <h3 :title="displayName(ch)">{{ displayName(ch) }}</h3>
            <p v-if="ch.subscriberCount" class="channel-meta">{{ formatNumber(ch.subscriberCount) }} subscribers</p>
            <span v-if="ch.pending || ch.metadataStatus === 'pending' || ch.metadataStatus === 'loading'" class="channel-badge">Updating details...</span>
            <span v-else-if="ch.metadataStatus === 'failed'" class="channel-badge error">Details unavailable - refresh or edit</span>
          </div>
          <div v-if="!ch.pending" class="channel-card-actions" @click.stop>
            <div class="dropdown-container">
              <button class="dropdown-trigger" type="button" @click="toggleDropdown(ch.id, $event)" title="Channel actions">...</button>
              <div class="dropdown-menu" :class="{ open: openDropdown === ch.id }" :style="openDropdown === ch.id ? menuStyle : undefined">
                <button class="dropdown-item" type="button" @click="startEdit(ch)">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                  Edit
                </button>
                <button class="dropdown-item" type="button" @click="refresh(ch)">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
                  Refresh
                </button>
                <button class="dropdown-item danger" type="button" @click="unsubscribe(ch)">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 11a4 4 0 1 0-8 0"/><path d="M4 21a8 8 0 0 1 16 0"/><line x1="18" y1="8" x2="22" y2="12"/><line x1="22" y1="8" x2="18" y2="12"/></svg>
                  Unsubscribe
                </button>
              </div>
            </div>
          </div>
          <form v-if="editingId === ch.id" class="channel-edit" @submit.prevent="saveEdit(ch)" @click.stop>
            <input v-model="editName" type="text" placeholder="Display name" aria-label="Channel display name">
            <input v-model="editAvatar" type="text" placeholder="Avatar URL (optional)" aria-label="Channel avatar URL">
            <div class="edit-actions">
              <button class="btn btn-primary btn-sm" type="submit" :disabled="savingEdit || !editName.trim()">Save</button>
              <button class="btn btn-quiet btn-sm" type="button" @click="editingId = null">Cancel</button>
            </div>
          </form>
        </div>
      </div>
    </section>

    <section v-if="selectedChannel" class="panel panel-pad">
      <div class="section-title" style="justify-content:space-between">
        <div>
          <h2 style="margin:0">{{ displayName(selectedChannel) }}</h2>
          <p class="video-count" aria-live="polite">
            {{ currentVideos.length }} loaded{{ currentState.hasMore ? ' - more available' : '' }}
          </p>
        </div>
        <button class="btn btn-primary" type="button" @click="downloadSelected" :disabled="selectedVideos.length === 0 || downloading">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right:4px"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          {{ downloading ? 'Queueing...' : `Download Selected (${selectedVideos.length})` }}
        </button>
      </div>

      <div class="download-options">
        <div class="download-option">
          <span>Resolution</span>
          <BaseSelect
            id="channel-download-quality"
            v-model="downloadQuality"
            :options="qualityOptions"
            aria-label="Download resolution"
          />
        </div>
        <div class="download-option">
          <span>Format</span>
          <BaseSelect
            id="channel-download-container"
            v-model="downloadContainer"
            :options="containerOptions"
            aria-label="Download format"
          />
        </div>
      </div>

      <div class="video-toolbar" role="group" aria-label="Video type">
        <button
          v-for="option in typeOptions"
          :key="option.value"
          class="btn btn-sm"
          type="button"
          :class="{ active: videoType === option.value }"
          :aria-pressed="videoType === option.value"
          @click="changeType(option.value)"
        >
          {{ option.label }}
        </button>
        <button class="btn btn-quiet btn-sm" type="button" @click="reloadVideos" :disabled="currentState.loading">Refresh list</button>
      </div>

      <div v-if="currentState.loading && currentVideos.length === 0" class="loading-state">
        <div class="loader"></div>
        <p>Loading videos...</p>
        <div class="loading-skeleton" aria-hidden="true">
          <span v-for="n in 4" :key="`video-skel-${n}`" class="skeleton" :style="{ width: `${90 - n * 9}%` }"></span>
        </div>
      </div>

      <div v-else-if="currentVideos.length === 0" class="empty-state" style="min-height:120px">
        <p class="empty-title">{{ currentState.error ? 'Could not load videos' : 'No videos found' }}</p>
        <p class="empty-copy">{{ currentState.error || 'Try a different type or refresh the list.' }}</p>
      </div>

      <template v-else>
        <div class="videos-grid">
          <div
            v-for="(video, idx) in currentVideos"
            :key="video.id || video.url || idx"
            class="video-card stagger-item"
            v-spotlight
            :style="{ '--stagger': Math.min(idx, 10) }"
            :class="{ selected: isSelected(video) }"
            @click="toggleSelect(video)"
          >
            <div class="video-thumb">
              <img v-if="videoThumb(video)" :src="videoThumb(video)" :alt="video.title" loading="lazy" referrerpolicy="no-referrer">
              <div v-else class="video-thumb-placeholder">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color:var(--faint)"><path d="M8 5v14l11-7z"/></svg>
              </div>
              <span class="duration-badge">{{ formatDuration(video.duration) }}</span>
              <span v-if="video.type" class="type-badge" :class="'type-' + video.type">{{ video.type }}</span>
              <div class="select-overlay" :class="{ selected: isSelected(video) }">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
              </div>
            </div>
            <div class="video-info">
              <h4 class="line-clamp-2">{{ video.title }}</h4>
              <p class="video-meta">
                {{ video.uploaded ? formatDate(video.uploaded) : '' }}{{ video.viewCount ? ' · ' + formatNumber(video.viewCount) + ' views' : '' }}
              </p>
            </div>
          </div>
        </div>
        <div class="load-more">
          <button v-if="currentState.hasMore" class="btn" type="button" @click="loadMore" :disabled="currentState.loading">
            {{ currentState.loading ? 'Loading more...' : 'Load more' }}
          </button>
          <span v-else class="load-more-end">All loaded videos are shown</span>
        </div>
      </template>
    </section>
  </main>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useToast } from '../composables/useToast'
import { useDialog } from '../composables/useDialog'
import { useChannels } from '../composables/useChannels'
import { useFloatingMenu } from '../composables/useFloatingMenu'
import BaseSelect from '../components/BaseSelect.vue'

const { showToast } = useToast()
const { confirmDialog } = useDialog()
const { menuStyle, positionMenu, resetMenu } = useFloatingMenu()
const {
  channels,
  channelsLoading,
  subscribing,
  selectedChannel,
  selectedChannelId,
  videoState,
  start,
  stop,
  subscribeChannel,
  unsubscribeChannel,
  updateChannelDetails,
  refreshChannel,
  selectChannel: openChannel,
  setVideoType,
  reloadVideos: reloadChannelVideos,
  loadMoreVideos,
  nameFromChannelUrl,
} = useChannels()

const channelUrl = ref('')
const channelSearch = ref('')
const openDropdown = ref(null)
const editingId = ref(null)
const editName = ref('')
const editAvatar = ref('')
const savingEdit = ref(false)
const downloading = ref(false)
const selectedVideos = ref([])
const typeOptions = [
  { value: 'all', label: 'All' },
  { value: 'videos', label: 'Videos' },
  { value: 'shorts', label: 'Shorts' },
  { value: 'streams', label: 'Streams' },
]
const qualityOptions = [
  { value: '1080p', label: '1080p' },
  { value: '720p', label: '720p' },
  { value: '480p', label: '480p' },
  { value: '360p', label: '360p' },
  { value: '1440p', label: '1440p' },
  { value: '2160p', label: '2160p (4K)' },
  { value: 'best', label: 'Best available (may be 4K)' },
]
const containerOptions = [
  { value: '', label: 'Auto' },
  { value: 'mp4', label: 'mp4' },
  { value: 'webm', label: 'webm' },
  { value: 'mkv', label: 'mkv' },
]
const downloadQuality = ref('1080p')
const downloadContainer = ref('')

const currentState = computed(() => {
  if (!selectedChannelId.value) return { videos: [], loading: false, hasMore: false, error: '', type: 'all' }
  return videoState[selectedChannelId.value] || { videos: [], loading: false, hasMore: false, error: '', type: 'all' }
})
const currentVideos = computed(() => currentState.value.videos || [])
const videoType = computed(() => currentState.value.type || 'all')
const filteredChannels = computed(() => {
  const query = channelSearch.value.trim().toLowerCase()
  if (!query) return channels.value
  return channels.value.filter(channel => [displayName(channel), channel.name, channel.url, channel.id]
    .some(value => String(value || '').toLowerCase().includes(query)))
})

function displayName(channel) {
  if (!channel) return ''
  if (channel.name && !/^https?:\/\//i.test(channel.name)) return channel.name
  return nameFromChannelUrl(channel.url) || channel.name || channel.id || 'Channel'
}

async function toggleDropdown(id, event) {
  if (openDropdown.value === id) {
    openDropdown.value = null
    resetMenu()
    return
  }
  const trigger = event.currentTarget
  openDropdown.value = id
  await nextTick()
  positionMenu(trigger)
}

function closeDropdown() {
  if (openDropdown.value !== null) {
    openDropdown.value = null
    resetMenu()
  }
}

function handleClickOutside(event) {
  if (!event.target.closest('.dropdown-container')) closeDropdown()
}

function handleViewportChange() {
  closeDropdown()
}

async function subscribe() {
  const url = channelUrl.value.trim()
  if (!url || subscribing.value) return
  const result = await subscribeChannel(url, nameFromChannelUrl(url))
  if (result.ok) {
    channelUrl.value = ''
    showToast('Channel subscribed', 'success')
  } else {
    showToast(result.error, 'error')
  }
}

async function unsubscribe(ch) {
  closeDropdown()
  const ok = await confirmDialog({
    title: 'Unsubscribe?',
    message: `Unsubscribe from "${displayName(ch)}"?`,
    confirmLabel: 'Unsubscribe',
    danger: true,
  })
  if (!ok) return
  try {
    await unsubscribeChannel(ch.id)
    selectedVideos.value = []
    if (editingId.value === ch.id) editingId.value = null
    showToast('Unsubscribed', 'success')
  } catch (error) {
    showToast(error.message, 'error')
  }
}

function startEdit(ch) {
  closeDropdown()
  editingId.value = ch.id
  editName.value = displayName(ch)
  editAvatar.value = ch.avatar || ''
}

async function saveEdit(ch) {
  if (!editName.value.trim()) return
  savingEdit.value = true
  try {
    await updateChannelDetails(ch.id, {
      name: editName.value.trim(),
      avatar: editAvatar.value.trim(),
    })
    editingId.value = null
    showToast('Channel details saved', 'success')
  } catch (error) {
    showToast(error.message, 'error')
  } finally {
    savingEdit.value = false
  }
}

async function refresh(ch) {
  closeDropdown()
  try {
    await refreshChannel(ch.id)
    showToast('Channel details refreshed', 'success')
  } catch (error) {
    showToast(error.message, 'error')
  }
}

async function selectChannel(ch) {
  if (ch.pending) return
  closeDropdown()
  selectedVideos.value = []
  const result = await openChannel(ch.id)
  if (!result.ok && result.error !== 'Loading') showToast(result.error, 'error')
}

async function changeType(type) {
  selectedVideos.value = []
  const result = await setVideoType(type)
  if (!result.ok && result.error !== 'Loading') showToast(result.error, 'error')
}

async function reloadVideos() {
  selectedVideos.value = []
  const result = await reloadChannelVideos()
  if (!result.ok && result.error !== 'Loading') showToast(result.error, 'error')
}

async function loadMore() {
  const result = await loadMoreVideos()
  if (!result.ok && result.error !== 'Loading') showToast(result.error, 'error')
}

function videoThumb(video) {
  if (video.thumbnail) return video.thumbnail
  const id = video.id || (video.url ? extractVideoId(video.url) : null)
  if (id) return `https://img.youtube.com/vi/${id}/mqdefault.jpg`
  return null
}

function extractVideoId(url) {
  if (!url) return null
  const match = url.match(/(?:v=|youtu\.be\/|shorts\/)([a-zA-Z0-9_-]{11})/)
  return match ? match[1] : null
}

function isSelected(video) {
  return selectedVideos.value.some(item => (item.id || item.url) === (video.id || video.url))
}

function toggleSelect(video) {
  const id = video.id || video.url
  const idx = selectedVideos.value.findIndex(item => (item.id || item.url) === id)
  if (idx >= 0) {
    selectedVideos.value.splice(idx, 1)
  } else {
    selectedVideos.value.push(video)
  }
}

async function downloadSelected() {
  const videos = selectedVideos.value
  if (videos.length === 0 || downloading.value) return
  const urls = videos.map(video => video.url || video.webpage_url).filter(Boolean)
  if (urls.length === 0) {
    showToast('No valid video URLs to queue', 'error')
    return
  }

  downloading.value = true
  try {
    const res = await fetch('/api/download/queue/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        urls,
        titles: videos.map(video => video.title || video.name || video.url || video.webpage_url).filter(Boolean),
        title: displayName(selectedChannel.value),
        quality: downloadQuality.value,
        format: downloadContainer.value || 'auto',
        area: 'channels',
      }),
    })
    if (res.ok) {
      const result = await res.json()
      showToast(`Queued ${result.count || urls.length} of ${urls.length} videos`, 'success')
      selectedVideos.value = []
    } else {
      const data = await res.json().catch(() => ({}))
      showToast(data.error || 'Failed to queue downloads', 'error')
    }
  } catch (error) {
    let queued = 0
    for (const video of videos) {
      try {
        const res = await fetch('/api/download/queue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: video.url || video.webpage_url,
            title: video.title || video.name || video.url || video.webpage_url,
            quality: downloadQuality.value,
            format: downloadContainer.value || 'auto',
            area: 'channels',
          }),
        })
        if (res.ok) queued++
      } catch {}
    }
    showToast(`Queued ${queued} of ${videos.length} videos`, queued > 0 ? 'success' : 'error')
    if (queued > 0) selectedVideos.value = []
  } finally {
    downloading.value = false
  }
}

function formatDuration(seconds) {
  if (seconds == null || isNaN(seconds)) return ''
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)
  if (hours > 0) return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  return `${minutes}:${secs.toString().padStart(2, '0')}`
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  if (/^\d{8}$/.test(dateStr)) {
    const date = new Date(dateStr.slice(0, 4), parseInt(dateStr.slice(4, 6)) - 1, dateStr.slice(6, 8))
    if (!isNaN(date.getTime())) return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  }
  const date = new Date(dateStr)
  if (isNaN(date.getTime())) return dateStr
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function formatNumber(value) {
  if (value == null || value === '') return ''
  const num = Number(value)
  if (isNaN(num)) return ''
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M'
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K'
  return num.toString()
}

onMounted(async () => {
  start()
  document.addEventListener('click', handleClickOutside)
  window.addEventListener('scroll', handleViewportChange, true)
  window.addEventListener('resize', handleViewportChange)
  try {
    const res = await fetch('/api/output-defaults')
    if (!res.ok) return
    const defaults = await res.json()
    if (defaults.applyDefaults === false || defaults.applyDefaultsChannels === false) return
    if (defaults.quality) downloadQuality.value = defaults.quality
    if (defaults.videoFormat) {
      downloadContainer.value = defaults.videoFormat === 'auto' ? '' : defaults.videoFormat
    }
  } catch {}
})
onUnmounted(() => {
  stop()
  document.removeEventListener('click', handleClickOutside)
  window.removeEventListener('scroll', handleViewportChange, true)
  window.removeEventListener('resize', handleViewportChange)
})
</script>

<style scoped>
.subscribe-bar {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  margin-bottom: 12px;
}
.channels-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 18px;
}
.channels-toolbar input {
  flex: 1;
  min-width: 0;
}
.search-count {
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.channels-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 14px;
}
.channel-card {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  padding: 16px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 13px;
  box-shadow: var(--shadow-soft);
  transition: transform 140ms ease, box-shadow 140ms ease, border-color 140ms ease;
}
.channel-card.menu-open,
.channel-card.menu-open:hover {
  z-index: 30;
  transform: none;
}
.channel-card:hover {
  box-shadow: var(--shadow);
  transform: translateY(-2px);
}
.channel-card.selected {
  border-color: var(--brand);
  box-shadow: 0 0 0 2px var(--brand-soft);
}
.channel-card.pending {
  opacity: 0.7;
}
.channel-avatar {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  overflow: hidden;
  flex-shrink: 0;
}
.channel-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.channel-avatar-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--brand-soft);
  color: var(--brand);
  font-size: 20px;
  font-weight: 800;
}
.channel-info {
  flex: 1;
  min-width: 120px;
  cursor: pointer;
}
.channel-info h3 {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 720;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.channel-meta {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
.channel-badge {
  display: inline-block;
  margin-top: 5px;
  font-size: 11px;
  color: var(--muted);
}
.channel-badge.error {
  color: var(--red);
}
.channel-card-actions {
  margin-left: auto;
  align-self: flex-end;
}
.channel-edit {
  flex-basis: 100%;
  display: grid;
  gap: 8px;
}
.edit-actions {
  display: flex;
  gap: 8px;
}
.download-options {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 14px;
}
.download-option {
  display: grid;
  gap: 6px;
  flex: 1 1 160px;
  max-width: 220px;
}
.download-option > span {
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.video-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}
.video-toolbar .active {
  border-color: var(--brand);
  color: var(--brand);
}
.video-count {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--muted);
}
.videos-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 14px;
}
.video-card {
  border: 1px solid var(--line);
  border-radius: 13px;
  overflow: hidden;
  cursor: pointer;
  background: var(--surface);
  box-shadow: var(--shadow-soft);
  transition: transform 140ms ease, box-shadow 140ms ease, border-color 140ms ease;
}
.video-card:hover {
  box-shadow: var(--shadow);
  transform: translateY(-2px);
}
.video-card.selected {
  border-color: var(--brand);
  box-shadow: 0 0 0 2px var(--brand-soft);
}
.video-thumb {
  position: relative;
  aspect-ratio: 16 / 9;
  background: var(--surface-3);
  overflow: hidden;
}
.video-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.video-thumb-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--surface-3);
  color: var(--faint);
}
.duration-badge {
  position: absolute;
  right: 8px;
  bottom: 8px;
  padding: 3px 7px;
  border-radius: 6px;
  background: rgba(17,24,39,0.82);
  color: #fff;
  font-size: 11px;
  font-weight: 720;
}
.type-badge {
  position: absolute;
  left: 8px;
  top: 8px;
  padding: 3px 7px;
  border-radius: 6px;
  color: #fff;
  font-size: 11px;
  font-weight: 720;
  text-transform: uppercase;
}
.type-badge.type-video { background: rgba(37,99,235,0.86); }
.type-badge.type-short { background: rgba(236,72,153,0.86); }
.type-badge.type-stream { background: rgba(34,197,94,0.86); }
.select-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0,0,0,0.4);
  opacity: 0;
  transition: opacity 140ms ease;
}
.video-card:hover .select-overlay {
  opacity: 1;
}
.select-overlay.selected {
  opacity: 1;
  background: rgba(37,99,235,0.3);
}
.select-overlay svg {
  color: #fff;
}
.video-info {
  padding: 12px;
}
.video-info h4 {
  margin: 0 0 6px;
  font-size: 13px;
  font-weight: 720;
  line-height: 1.35;
}
.video-meta {
  margin: 0;
  font-size: 11px;
  color: var(--muted);
}
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.load-more {
  display: flex;
  justify-content: center;
  padding: 18px 0 4px;
}
.load-more-end {
  font-size: 12px;
  color: var(--muted);
}

/* Responsive */
@media (max-width: 680px) {
  .subscribe-bar {
    grid-template-columns: 1fr;
  }
  .channels-grid {
    grid-template-columns: 1fr;
  }
  .videos-grid {
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  }
}
</style>
