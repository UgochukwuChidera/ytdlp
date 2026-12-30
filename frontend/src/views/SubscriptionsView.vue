<template>
  <div class="layout">
    <section class="channels">
      <form class="row add" @submit.prevent="subscribe">
        <input v-model="newUrl" type="text" class="grow" placeholder="Channel link" aria-label="Channel link">
        <button type="submit" class="btn" :disabled="subscribing || !newUrl.trim()">Subscribe</button>
      </form>
      <input v-if="channels.length > 5" v-model="search" type="search" placeholder="Search channels" aria-label="Search channels">
      <p v-if="channelsLoading && !channels.length" class="muted">Loading…</p>
      <p v-else-if="!channels.length" class="muted">No subscriptions yet. Paste a channel link to start.</p>
      <ul>
        <li v-for="c in filtered" :key="c.id">
          <button type="button" :aria-current="c.id === selectedChannelId" :disabled="c.pending" @click="select(c.id)">
            <img v-if="c.avatar" :src="c.avatar" alt="" referrerpolicy="no-referrer">
            <span v-else class="initial" aria-hidden="true">{{ (c.name || '?')[0].toUpperCase() }}</span>
            <span class="grow">
              <span class="truncate name">{{ c.name }}</span>
              <span class="muted small truncate name">{{ channelMeta(c) }}</span>
            </span>
          </button>
        </li>
      </ul>
    </section>

    <section class="stack videos">
      <div v-if="!selectedChannel" class="empty">Pick a channel to browse its videos.</div>
      <template v-else>
        <header class="row">
          <h1 class="grow truncate">{{ selectedChannel.name }}</h1>
          <button type="button" class="btn sm" @click="edit">Edit</button>
          <button type="button" class="btn sm" :disabled="refreshing" @click="refresh">{{ refreshing ? 'Refreshing…' : 'Refresh' }}</button>
          <button type="button" class="btn sm danger" @click="unsubscribe">Unsubscribe</button>
        </header>

        <form v-if="editing" class="row" @submit.prevent="saveEdit">
          <label class="field">Name <input v-model="editing.name" type="text" required></label>
          <label class="field grow">Avatar link <input v-model="editing.avatar" type="url" class="grow"></label>
          <button type="submit" class="btn sm primary">Save</button>
          <button type="button" class="btn sm" @click="editing = null">Cancel</button>
        </form>

        <div class="seg" role="group" aria-label="Video type">
          <button v-for="t in TYPES" :key="t" type="button" :aria-pressed="state.type === t" :disabled="state.loading" @click="setType(t)">{{ t[0].toUpperCase() + t.slice(1) }}</button>
        </div>

        <div v-if="state.error" class="notice error">{{ state.error }}</div>
        <template v-if="state.videos.length">
          <OptionsBar :options="options" />
          <VideoList v-model="selected" :items="state.videos" :options="options" :choices="choices" @choose="choose" @queue="queueOne" @view="view" />
          <div class="row" :class="{ actionbar: selected.length }">
            <button type="button" class="btn primary" :disabled="!selected.length" @click="downloadSelected">Download selected ({{ selected.length }})</button>
            <button v-if="selected.length" type="button" class="btn" @click="clear">Clear selection</button>
            <button v-if="state.hasMore" type="button" class="btn" :disabled="state.loading" @click="loadMoreVideos">{{ state.loading ? 'Loading…' : 'Load more' }}</button>
          </div>
        </template>
        <div v-else-if="state.loading" class="empty">Loading videos…</div>
        <div v-else-if="!state.error" class="empty">No videos here.</div>
      </template>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import OptionsBar from '../components/OptionsBar.vue'
import VideoList from '../components/VideoList.vue'
import { useChannels } from '../composables/useChannels'
import { useDialog } from '../composables/useDialog'
import { useLookup } from '../composables/useLookup'
import { useOutputOptions } from '../composables/useOutputOptions'
import { useSelection } from '../composables/useSelection'
import { batches, bodyFor } from '../lib/choice'
import { useQueue } from '../composables/useQueue'
import { useToast } from '../composables/useToast'
import { count } from '../lib/format'

const TYPES = ['all', 'videos', 'shorts', 'streams']

const {
  channels, channelsLoading, subscribing, selectedChannel, selectedChannelId, videoState,
  start, stop, subscribeChannel, unsubscribeChannel, updateChannelDetails, refreshChannel,
  selectChannel, setVideoType, reloadVideos, loadMoreVideos, nameFromChannelUrl,
} = useChannels()
const { add, addBatches } = useQueue()
const { confirmDialog } = useDialog()
const { showToast } = useToast()
const { lookup } = useLookup()
const router = useRouter()
const options = useOutputOptions('channels')
const { selected: selection, choices, choose, clear } = useSelection(() => `channel:${selectedChannelId.value}`)
const selected = selection()

const newUrl = ref('')
const search = ref('')
const editing = ref(null)
const refreshing = ref(false)

onMounted(start)
onUnmounted(stop)

watch(selectedChannelId, () => {
  editing.value = null
})

const filtered = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return channels.value.filter((c) => !needle || (c.name || '').toLowerCase().includes(needle))
})
const state = computed(() => videoState[selectedChannelId.value] || { videos: [], type: 'all', loading: true })

function channelMeta(c) {
  if (c.metadataStatus === 'failed') return 'Details unavailable'
  if (c.pending || ['pending', 'loading'].includes(c.metadataStatus)) return 'Fetching details…'
  return c.subscriberCount ? `${count(c.subscriberCount)} subscribers` : ''
}

async function select(id) {
  await selectChannel(id)
}

async function subscribe() {
  const url = newUrl.value.trim()
  if (!url) return
  const full = /^https?:\/\//i.test(url) ? url : `https://${url}`
  newUrl.value = ''
  const res = await subscribeChannel(full, nameFromChannelUrl(full))
  if (res.ok) select(res.channel.id)
  else {
    newUrl.value = url
    showToast(res.error, 'error')
  }
}

async function guarded(action) {
  try {
    await action()
  } catch (e) {
    showToast(e.message, 'error')
  }
}

function edit() {
  editing.value = { name: selectedChannel.value.name, avatar: selectedChannel.value.avatar || '' }
}
const saveEdit = () => guarded(async () => {
  await updateChannelDetails(selectedChannelId.value, editing.value)
  editing.value = null
})

async function refresh() {
  refreshing.value = true
  await guarded(async () => {
    await refreshChannel(selectedChannelId.value)
    selected.value = []
    await reloadVideos()
  })
  refreshing.value = false
}

async function unsubscribe() {
  const ok = await confirmDialog({
    title: 'Unsubscribe?',
    message: `${selectedChannel.value.name} is removed from your list. Downloaded files stay.`,
    confirmLabel: 'Unsubscribe',
    danger: true,
  })
  if (ok) guarded(() => unsubscribeChannel(selectedChannelId.value))
}

function setType(type) {
  selected.value = []
  setVideoType(type)
}

const queueOne = (item) => add({ ...bodyFor(options, choices.value[item.url]), url: item.url, title: item.title })

async function downloadSelected() {
  const chosen = new Set(selected.value)
  const items = state.value.videos.filter((v) => chosen.has(v.url))
  if (await addBatches(batches(items, options, choices.value))) clear()
}

function view(item) {
  router.push('/download')
  lookup(item.url)
}
</script>

<style scoped>
.layout { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 20px; align-items: start; }
.channels { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.add { flex-wrap: nowrap; }
ul { list-style: none; margin: 0; padding: 0; }
li button { display: flex; align-items: center; gap: 9px; width: 100%; padding: 6px 8px; border: 0; border-radius: 6px; background: none; text-align: left; cursor: pointer; }
li button:hover { background: var(--side); }
li button[aria-current='true'] { background: var(--accent-soft); }
li img, .initial { width: 28px; height: 28px; border-radius: 50%; flex: none; object-fit: cover; }
.initial { display: grid; place-items: center; background: var(--line-soft); font-weight: 600; }
.name { display: block; }
.videos { min-width: 0; }
.videos .seg { align-self: flex-start; }
@media (max-width: 1100px) { .layout { grid-template-columns: 1fr; } }
</style>
