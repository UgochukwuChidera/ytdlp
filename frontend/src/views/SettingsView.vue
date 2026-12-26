<template>
  <div class="settings">
    <section>
      <header class="row">
        <h1 class="grow">Binaries</h1>
        <button type="button" class="btn sm" @click="openBinFolder">Open folder</button>
        <button type="button" class="btn sm primary" :disabled="busy" @click="installAll">{{ busy ? 'Downloading…' : 'Download all' }}</button>
      </header>
      <div v-if="setupError" class="notice error" role="alert">{{ setupError }}</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Installed</th><th class="hide-narrow">Latest</th><th>Status</th><th><span class="sr-only">Action</span></th></tr></thead>
          <tbody>
            <tr v-for="b in binaries" :key="b.name">
              <td class="mono">{{ b.name }}</td>
              <td class="num version">{{ b.installed || '—' }}</td>
              <td class="num hide-narrow version">{{ b.latest || '—' }}</td>
              <td :class="b.tone">{{ b.label }}</td>
              <td class="right">
                <button v-if="b.name !== 'ffprobe'" type="button" class="btn sm" :disabled="busy" @click="install(b.name)">{{ b.installed ? 'Update' : 'Download' }}</button>
                <span v-else class="muted small">with ffmpeg</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="muted small">Stored in <span class="mono">{{ status?.binDir || 'the app data directory' }}</span></p>
    </section>

    <section>
      <h1>Downloads</h1>
      <div class="list">
        <label class="item">
          <span><b>Parallel downloads</b><small>How many run at once.</small></span>
          <select :value="concurrency" @change="setConcurrency($event.target.value)">
            <option v-for="n in 10" :key="n" :value="n">{{ n }}</option>
          </select>
        </label>
        <template v-if="defaults">
          <label class="item">
            <span><b>Default resolution</b><small>Pre-selected for new downloads.</small></span>
            <select :value="defaults.quality" @change="setDefault('quality', $event.target.value)">
              <option v-for="q in ['best', '2160p', '1440p', '1080p', '720p', '480p', '360p']" :key="q" :value="q">{{ q === 'best' ? 'Best available' : q }}</option>
            </select>
          </label>
          <label class="item">
            <span><b>Default video container</b><small>Auto lets yt-dlp choose.</small></span>
            <select :value="defaults.videoFormat" @change="setDefault('videoFormat', $event.target.value)">
              <option v-for="f in ['auto', 'mp4', 'webm', 'mkv']" :key="f" :value="f">{{ f }}</option>
            </select>
          </label>
          <label class="item">
            <span><b>Default audio format</b><small>m4a avoids re-encoding.</small></span>
            <select :value="defaults.audioFormat" @change="setDefault('audioFormat', $event.target.value)">
              <option v-for="f in ['m4a', 'mp3', 'opus', 'flac', 'wav']" :key="f" :value="f">{{ f }}</option>
            </select>
          </label>
          <div class="item">
            <span><b>Use these defaults</b><small>Otherwise new downloads start at 1080p, Auto.</small></span>
            <span class="row checks">
              <label v-for="[key, label] in AREAS" :key="key">
                <input type="checkbox" :checked="defaults[key]" :disabled="key !== 'applyDefaults' && !defaults.applyDefaults" @change="setDefault(key, $event.target.checked)">
                {{ label }}
              </label>
            </span>
          </div>
        </template>
      </div>
    </section>

    <section>
      <header class="row">
        <h1 class="grow">yt-dlp options</h1>
        <input v-model="search" type="search" placeholder="Find a flag" aria-label="Find a flag">
        <button type="button" class="btn sm" @click="reset">Reset</button>
        <button type="button" class="btn sm primary" :disabled="!dirty" @click="applyOptions">Apply</button>
      </header>
      <p class="muted small">
        Added to every download, and visible in the command preview.
        <button v-if="platform" type="button" class="link" @click="showAll = !showAll">{{ showAll ? `Only ${platform} options` : 'Show options for every system' }}</button>
      </p>
      <p v-if="optionsError" class="notice error">{{ optionsError }}</p>
      <div class="list">
        <details v-for="cat in categories" :key="cat.key" :open="Boolean(search) || undefined">
          <summary>{{ cat.label }} <span class="muted small">{{ cat.options.length }}<template v-if="cat.active"> · {{ cat.active }} set</template></span></summary>
          <label v-for="opt in cat.options" :key="opt.flag" class="item">
            <span><b>{{ opt.label || opt.flag }}</b><small class="mono">{{ opt.flag }}{{ opt.param ? ` ${opt.param}` : '' }}</small></span>
            <input v-if="opt.type === 'boolean'" type="checkbox" :checked="values[opt.flag] === true" @change="setValue(opt.flag, $event.target.checked)">
            <select v-else-if="opt.type === 'choice'" :value="values[opt.flag] || ''" @change="setValue(opt.flag, $event.target.value)">
              <option value="">Default</option>
              <option v-for="c in opt.choices" :key="c" :value="c">{{ c }}</option>
            </select>
            <input v-else :type="opt.type === 'number' ? 'number' : 'text'" :value="values[opt.flag] || ''" :placeholder="opt.param" @input="setValue(opt.flag, $event.target.value)">
          </label>
        </details>
        <p v-if="catalogue && !categories.length" class="item muted">No flag matches.</p>
      </div>
    </section>

    <section>
      <h1>App</h1>
      <div class="row">
        <button type="button" class="btn sm" @click="$emit('changelog')">What’s new</button>
        <span class="muted small">Version {{ appVersion }}</span>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, shallowRef } from 'vue'
import { useDialog } from '../composables/useDialog'
import { resetOutputOptions } from '../composables/useOutputOptions'
import { useSystem } from '../composables/useSystem'
import { useToast } from '../composables/useToast'
import { appVersion } from '../data/changelog'
import { api } from '../lib/api'

defineEmits(['changelog'])

const AREAS = [['applyDefaults', 'Enabled'], ['applyDefaultsHome', 'Download'], ['applyDefaultsChannels', 'Subscriptions']]
const CATEGORY_LABELS = {
  general: 'General', videoSelection: 'Video selection', downloadOptions: 'Downloading', filesystem: 'Filesystem',
  thumbnails: 'Thumbnails', subtitles: 'Subtitles', postProcessing: 'Post-processing', network: 'Network', verbosity: 'Logging',
}

const { status, refresh: refreshStatus } = useSystem()
const { confirmDialog } = useDialog()
const { showToast } = useToast()
const fail = (e) => showToast(e.message, 'error')

/* Binaries */
const updates = ref(null)
const progress = reactive({})
const busy = ref(false)
const setupError = ref('')
let stream = null

const binaries = computed(() => ['yt-dlp', 'ffmpeg', 'ffprobe'].map((name) => {
  const found = status.value?.binaries?.find((b) => b.name === name)
  const update = name === 'yt-dlp' ? updates.value?.ytDlp : updates.value?.ffmpeg
  const installed = found?.exists ? found.version || 'unknown' : null
  let label = 'Up to date'
  let tone = 'ok'
  if (!status.value) [label, tone] = ['Checking…', 'muted']
  else if (progress[name] != null) [label, tone] = [`Downloading ${Math.round(progress[name])}%`, '']
  else if (found?.corrupt) [label, tone] = ['Corrupt', 'bad']
  else if (!installed) [label, tone] = ['Not installed', 'bad']
  else if (update?.updateAvailable) [label, tone] = ['Update available', 'warn']
  else if (!update?.latest || update.latest === 'unknown') [label, tone] = ['Installed', 'muted']
  return { name, installed, latest: update?.latest === 'unknown' ? null : update?.latest, label, tone }
}))

async function loadBinaries() {
  await refreshStatus()
  try {
    updates.value = await api('/api/updates')
  } catch {
    // Offline: the installed versions still show.
  }
}

// Both installers report progress over an event stream that ends with 'all done'.
function watchSetup(url) {
  busy.value = true
  setupError.value = ''
  const finish = () => {
    stream?.close()
    stream = null
    busy.value = false
    for (const key of Object.keys(progress)) delete progress[key]
    loadBinaries()
  }
  stream = new EventSource(url)
  stream.onmessage = (event) => {
    const data = JSON.parse(event.data)
    if (data.step === 'error') {
      setupError.value = data.error || 'Download failed'
      finish()
    } else if (data.step === 'all' && data.status === 'done') {
      finish()
    } else if (data.step === 'yt-dlp' || data.step === 'ffmpeg') {
      if (data.status === 'done') delete progress[data.step]
      else progress[data.step] = data.percent || 0
    }
  }
  stream.onerror = () => {
    setupError.value = 'Lost the connection while downloading'
    finish()
  }
}
const installAll = () => watchSetup('/api/setup')
const install = (name) => watchSetup(`/api/setup/download/${name}`)
const openBinFolder = () => api('/api/open-folder', { method: 'POST', body: { folder: 'bin' } }).catch(fail)

/* Download behaviour */
const concurrency = ref(5)
const defaults = ref(null)

async function setConcurrency(value) {
  try {
    concurrency.value = (await api('/api/download/concurrency', { method: 'POST', body: { concurrency: Number(value) } })).concurrency
  } catch (e) {
    fail(e)
  }
}

async function setDefault(key, value) {
  try {
    defaults.value = await api('/api/output-defaults', { method: 'POST', body: { [key]: value } })
    resetOutputOptions()
  } catch (e) {
    fail(e)
  }
}

/* yt-dlp options */
const catalogue = shallowRef(null)
const values = reactive({})
const applied = ref('{}')
const platform = ref('')
const showAll = ref(false)
const search = ref('')
const optionsError = ref('')

const snapshot = () => JSON.stringify(Object.entries(values).sort())
const dirty = computed(() => snapshot() !== applied.value)

const categories = computed(() => {
  if (!catalogue.value) return []
  const needle = search.value.trim().toLowerCase()
  return Object.entries(catalogue.value).map(([key, list]) => {
    const options = list.filter((o) =>
      (showAll.value || !o.os || o.os === 'all' || o.os === platform.value) &&
      (!needle || `${o.flag} ${o.label}`.toLowerCase().includes(needle)))
    return { key, label: CATEGORY_LABELS[key] || key, options, active: list.filter((o) => o.flag in values).length }
  }).filter((c) => c.options.length)
})

function setValue(flag, value) {
  if (value === '' || value === false) delete values[flag]
  else values[flag] = value
}

async function loadOptions() {
  try {
    const { _platform, saved, ...rest } = await api('/api/options')
    platform.value = _platform
    catalogue.value = rest
    Object.assign(values, saved)
    applied.value = snapshot()
  } catch (e) {
    optionsError.value = `Couldn’t load options: ${e.message}`
  }
}

async function applyOptions() {
  try {
    await api('/api/options/apply', { method: 'POST', body: { options: { ...values } } })
    applied.value = snapshot()
    showToast('Options applied', 'success')
  } catch (e) {
    fail(e)
  }
}

async function reset() {
  if (!await confirmDialog({ title: 'Reset options?', message: 'Every yt-dlp flag goes back to its default.', confirmLabel: 'Reset', danger: true })) return
  try {
    await api('/api/options/reset', { method: 'POST' })
    for (const key of Object.keys(values)) delete values[key]
    applied.value = snapshot()
  } catch (e) {
    fail(e)
  }
}

onMounted(async () => {
  loadBinaries()
  loadOptions()
  try {
    concurrency.value = (await api('/api/download/concurrency')).concurrency
    defaults.value = await api('/api/output-defaults')
  } catch (e) {
    fail(e)
  }
})
onUnmounted(() => stream?.close())
</script>

<style scoped>
.settings { display: flex; flex-direction: column; gap: 32px; max-width: 720px; }
section { display: flex; flex-direction: column; gap: 10px; }
.version { max-width: 160px; overflow: hidden; text-overflow: ellipsis; }
.ok { color: var(--ok); }
.warn { color: var(--warn); }
.bad { color: var(--danger); }
.list { border: 1px solid var(--line-soft); border-radius: 8px; }
.list > * + * { border-top: 1px solid var(--line-soft); }
.item { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 9px 12px; margin: 0; }
.item > span:first-child { display: flex; flex-direction: column; min-width: 0; }
.item b { font-weight: 500; }
.item small { color: var(--muted); font-size: 12px; }
.checks { gap: 14px; }
.checks label { display: inline-flex; align-items: center; gap: 5px; }
summary { padding: 9px 12px; cursor: pointer; font-weight: 500; }
details .item { border-top: 1px solid var(--line-soft); padding-left: 28px; }
details input:not([type='checkbox']), details select { width: 180px; }
</style>
