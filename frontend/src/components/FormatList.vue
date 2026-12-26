<template>
  <details class="formats">
    <summary>All formats <span class="muted">({{ formats.length }})</span></summary>
    <div class="row tools">
      <input v-model="filter" type="search" class="grow" placeholder="Filter by code, codec, resolution…" aria-label="Filter formats">
      <select v-model="kind" aria-label="Stream type">
        <option value="">All streams</option>
        <option v-for="k in KINDS" :key="k" :value="k">{{ k }}</option>
      </select>
    </div>
    <div class="table-wrap scroll">
      <table>
        <thead>
          <tr>
            <th v-for="c in COLUMNS" :key="c.key" :aria-sort="ariaSort(c.key)">
              <button type="button" @click="toggle(c.key)">{{ c.label }}{{ sort.key === c.key ? (sort.dir > 0 ? ' ↑' : ' ↓') : '' }}</button>
            </th>
            <th><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="f in rows" :key="f.id" :class="{ selected: selected === f.id || selected === `${f.id}+bestaudio` }">
            <td class="mono">{{ f.id }}</td>
            <td>{{ f.ext }}</td>
            <td class="num">{{ f.resolution }}</td>
            <td>{{ f.kind }}</td>
            <td class="num">{{ f.bitrate ? `${Math.round(f.bitrate)}k` : '—' }}</td>
            <td class="num">{{ bytes(f.bytes) }}</td>
            <td>{{ f.codec }}</td>
            <td class="muted">{{ f.note }}</td>
            <td class="right num">
              <button type="button" class="link" @click="$emit('pick', f.id, f.kind)">Use</button>
              <button v-if="f.kind === 'video only'" type="button" class="link add" @click="$emit('pick', `${f.id}+bestaudio`, f.kind)">+ audio</button>
            </td>
          </tr>
          <tr v-if="!rows.length"><td :colspan="COLUMNS.length + 1" class="muted">No formats match.</td></tr>
        </tbody>
      </table>
    </div>
  </details>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { bytes } from '../lib/format'
import { codecName, formatBytes, hasAudio, hasVideo } from '../lib/presets'

const KINDS = ['video + audio', 'video only', 'audio only']
const COLUMNS = [
  { key: 'id', label: 'Code' },
  { key: 'ext', label: 'Ext' },
  { key: 'height', label: 'Resolution' },
  { key: 'kind', label: 'Stream' },
  { key: 'bitrate', label: 'Bitrate' },
  { key: 'bytes', label: 'Size' },
  { key: 'codec', label: 'Codec' },
  { key: 'note', label: 'Note' },
]

const props = defineProps({
  formats: { type: Array, required: true },
  seconds: { type: Number, default: 0 },
  selected: { type: String, default: '' },
})
defineEmits(['pick'])

const filter = ref('')
const kind = ref('')
const sort = reactive({ key: '', dir: 1 })

const described = computed(() => props.formats.map((f) => ({
  ...f,
  height: f.height || 0,
  resolution: f.width && f.height ? `${f.width}×${f.height}` : '—',
  kind: hasVideo(f) ? (hasAudio(f) ? 'video + audio' : 'video only') : (hasAudio(f) ? 'audio only' : 'other'),
  bitrate: f.tbr || f.abr || 0,
  bytes: formatBytes(f, props.seconds),
  codec: [codecName(f.vcodec), codecName(f.acodec)].filter(Boolean).join(' / '),
  note: f.note || '',
})))

const rows = computed(() => {
  const needle = filter.value.trim().toLowerCase()
  const list = described.value.filter((f) =>
    (!kind.value || f.kind === kind.value) &&
    (!needle || [f.id, f.ext, f.resolution, f.codec, f.note].join(' ').toLowerCase().includes(needle)))
  if (!sort.key) return list
  return list.sort((a, b) => sort.dir * (typeof a[sort.key] === 'number'
    ? a[sort.key] - b[sort.key]
    : String(a[sort.key]).localeCompare(String(b[sort.key]), undefined, { numeric: true })))
})

function toggle(key) {
  if (sort.key === key) sort.dir = -sort.dir
  else Object.assign(sort, { key, dir: 1 })
}

const ariaSort = (key) => (sort.key !== key ? 'none' : sort.dir > 0 ? 'ascending' : 'descending')
</script>

<style scoped>
summary { cursor: pointer; font-weight: 500; }
.tools { margin: 8px 0; }
.scroll { max-height: 320px; overflow: auto; }
.add { margin-left: 10px; }
</style>
