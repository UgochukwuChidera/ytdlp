<template>
  <div class="stack">
    <div v-if="missing" class="notice">
      yt-dlp and ffmpeg aren’t installed yet. <router-link to="/settings">Install them in Settings</router-link>.
    </div>

    <button v-if="previous" type="button" class="link back" @click="back">← Back to {{ previous.title || 'results' }}</button>

    <div v-if="loading" class="empty" role="status">Looking up {{ input }}…</div>
    <div v-else-if="error" class="notice error" role="alert">{{ error }}</div>
    <div v-else-if="!result" class="empty">
      <p>Paste a video, playlist or channel link above.</p>
      <p class="small">One lookup works out which it is.</p>
    </div>

    <!-- Single video -->
    <template v-else-if="result.kind === 'video'">
      <header class="video">
        <img v-if="thumbnail(video)" :src="thumbnail(video)" alt="" referrerpolicy="no-referrer">
        <div class="grow">
          <h1>{{ video.title }}</h1>
          <p class="muted">{{ meta }}</p>
          <p v-if="inPlaylist" class="small">
            This link is also part of a playlist.
            <button type="button" class="link" @click="lookup(result.query, { playlist: true })">Load the whole playlist</button>
          </p>
        </div>
      </header>

      <OptionsBar v-model:track="track" :options="options" :tracks="tracks" hide-quality @mode="selector = ''" />

      <div v-if="captions && !tracks.length" class="notice">This video has no captions.</div>

      <div v-if="selector" class="notice row">
        <span class="grow">Using exact format <code class="mono">{{ selector }}</code><span v-if="silent" class="muted"> (video only, no sound)</span></span>
        <button type="button" class="link" @click="selector = ''">Back to presets</button>
      </div>

      <div v-if="!captions && table.rows.length" class="table-wrap">
        <table>
          <thead>
            <tr><th class="pick"><span class="sr-only">Pick</span></th><th>Quality</th><th>Container</th><th class="hide-narrow">Video</th><th class="hide-narrow">Audio</th><th class="right">Size</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in table.rows" :key="row.quality" class="clickable" :class="{ selected: picked === row.quality }" @click="pickQuality(row.quality)">
              <td><input type="radio" name="preset" :checked="picked === row.quality" :aria-label="row.quality" @change="pickQuality(row.quality)"></td>
              <td><b>{{ row.quality === 'best' ? 'Best' : row.quality }}</b></td>
              <td>{{ row.container }}</td>
              <td class="hide-narrow">{{ row.video }}</td>
              <td class="hide-narrow">{{ row.audio || '—' }}</td>
              <td class="right num">{{ estimate(row.size) }}</td>
            </tr>
            <tr class="clickable" :class="{ selected: picked === 'audio' }" @click="pickAudio">
              <td><input type="radio" name="preset" :checked="picked === 'audio'" aria-label="Audio only" @change="pickAudio"></td>
              <td><b>Audio</b></td>
              <td>{{ options.audioFormat }}</td>
              <td class="hide-narrow">—</td>
              <td class="hide-narrow">{{ table.audio.codec || '—' }}</td>
              <td class="right num">{{ estimate(table.audio.size) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <label v-else-if="options.mode === 'video'" class="field">Resolution
        <select v-model="options.quality" @change="options.touched = true; selector = ''">
          <option v-for="q in ['best', '2160p', '1440p', '1080p', '720p', '480p', '360p']" :key="q">{{ q }}</option>
        </select>
      </label>

      <FormatList v-if="!captions && result.formats.length" :formats="result.formats" :seconds="video.duration || 0" :selected="selector" @pick="pickFormat" />

      <CommandPreview v-if="!captions || tracks.length" :url="video.url || result.query" :body="body" />

      <div class="row">
        <button type="button" class="btn primary big" :disabled="busy || (captions && !tracks.length)" @click="download">{{ downloadLabel }}</button>
      </div>
    </template>

    <!-- Playlist or channel -->
    <template v-else>
      <header>
        <h1>{{ result.title }}</h1>
        <p class="muted">{{ [result.uploader, `${result.entries.length} videos`].filter(Boolean).join(' · ') }}</p>
      </header>
      <template v-if="result.entries.length">
        <OptionsBar :options="options" />
        <VideoList v-model="selected" :items="result.entries" :options="options" :choices="choices" @choose="choose" @queue="queueOne" @view="view" />
        <CommandPreview v-if="selected.length" :url="selected[0]" :body="bodyFor(options, choices[selected[0]])" />
        <p v-if="selected.length > 1" class="muted small">The command is shown for the first selected video; the others differ in the link and any format of their own.</p>
        <div class="row" :class="{ actionbar: selected.length }">
          <button type="button" class="btn primary big" :disabled="!selected.length || busy" @click="downloadSelected">
            Download {{ selected.length }} {{ selected.length === 1 ? 'video' : 'videos' }}
          </button>
          <button v-if="selected.length" type="button" class="btn big" @click="clear">Clear selection</button>
        </div>
      </template>
      <div v-else class="empty">No videos found at this link.</div>
    </template>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import OptionsBar from '../components/OptionsBar.vue'
import CommandPreview from '../components/CommandPreview.vue'
import FormatList from '../components/FormatList.vue'
import VideoList from '../components/VideoList.vue'
import { useLookup } from '../composables/useLookup'
import { requestBody, useOutputOptions } from '../composables/useOutputOptions'
import { useQueue } from '../composables/useQueue'
import { useSystem } from '../composables/useSystem'
import { bytes, count, date, duration, thumbnail } from '../lib/format'
import { defaultTrack, trackKey } from '../lib/captions'
import { useSelection } from '../composables/useSelection'
import { batches, bodyFor } from '../lib/choice'
import { closestQuality, presetRows } from '../lib/presets'

const { input, loading, error, result, previous, lookup, back } = useLookup()
const { add, addBatches } = useQueue()
const { missing } = useSystem()
const options = useOutputOptions('home')

const selector = ref('')
const track = ref('')
const silent = ref(false)
// Keyed by the link, so returning to a playlist keeps what was ticked.
const { selected: selection, choices, choose, clear } = useSelection(() => `playlist:${result.value?.query}`)
const selected = selection(() => result.value?.entries?.map((v) => v.url) || [])
const busy = ref(false)

// A new result starts clean: format codes only mean something for their own video.
watch(result, (next) => {
  selector.value = ''
  track.value = defaultTrack(next?.captions || [])
}, { immediate: true })

const video = computed(() => result.value.video)
const meta = computed(() => [
  video.value.uploader,
  duration(video.value.duration),
  date(video.value.uploadDate),
  video.value.viewCount != null ? `${count(video.value.viewCount)} views` : '',
].filter(Boolean).join(' · '))
const inPlaylist = computed(() => /[?&]list=/.test(result.value.query))

const captions = computed(() => options.mode === 'captions')
const tracks = computed(() => result.value.captions || [])
const chosenTrack = computed(() => tracks.value.find((t) => trackKey(t) === track.value))

const table = computed(() => presetRows(result.value.formats, video.value.duration, options.container))
const quality = computed(() => closestQuality(table.value.rows, options.quality))
const picked = computed(() => (selector.value ? '' : options.mode === 'audio' ? 'audio' : quality.value))

const row = computed(() => table.value.rows.find((r) => r.quality === quality.value))

const body = computed(() => {
  const base = requestBody(options)
  if (result.value?.kind !== 'video') return base
  if (selector.value) return { area: base.area, outputTemplate: base.outputTemplate, formatSelector: selector.value }
  if (options.mode === 'audio') return base
  if (captions.value) return { ...base, subLangs: chosenTrack.value?.lang || 'en', autoSubs: Boolean(chosenTrack.value?.auto) }
  const format = row.value?.format === 'auto' ? 'auto' : base.format
  return { ...base, quality: quality.value, format }
})

const estimate = (size) => (size ? `≈ ${bytes(size)}` : '—')

const downloadLabel = computed(() => {
  if (captions.value) return `Download ${chosenTrack.value?.lang || ''} captions (.${options.subFormat})`
  if (selector.value) return `Download format ${selector.value}`
  if (options.mode === 'audio') return `Download ${options.audioFormat} audio`
  const name = quality.value === 'best' ? 'best quality' : quality.value
  return `Download ${name}${row.value?.size ? ` · ≈ ${bytes(row.value.size)}` : ''}`
})

function pickQuality(value) {
  selector.value = ''
  Object.assign(options, { mode: 'video', quality: value, touched: true })
}

function pickAudio() {
  selector.value = ''
  Object.assign(options, { mode: 'audio', touched: true })
}

function pickFormat(value, kind) {
  selector.value = value
  silent.value = kind === 'video only' && !value.includes('+')
}

async function download() {
  busy.value = true
  await add({ ...body.value, url: video.value.url || result.value.query, title: video.value.title })
  busy.value = false
}

async function downloadSelected() {
  busy.value = true
  const chosen = new Set(selected.value)
  const items = result.value.entries.filter((v) => chosen.has(v.url))
  // Ticks stay, as before; per-video formats don't carry into the next download.
  if (await addBatches(batches(items, options, choices.value))) {
    for (const url of Object.keys(choices.value)) choose(url, null)
  }
  busy.value = false
}

const queueOne = (item) => add({ ...bodyFor(options, choices.value[item.url]), url: item.url, title: item.title })
const view = (item) => lookup(item.url, { keepPrevious: true })
</script>

<style scoped>
.back { align-self: flex-start; }
.pick { width: 34px; }
.video { display: flex; gap: 14px; align-items: flex-start; }
.video img { width: 176px; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 6px; flex: none; background: var(--line-soft); }
.video p { margin-top: 3px; }
.big { height: 36px; padding: 0 18px; }
@media (max-width: 600px) {
  .video { flex-direction: column; }
  .video img { width: 100%; }
  .big { width: 100%; }
}
</style>
