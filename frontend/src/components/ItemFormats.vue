<template>
  <div class="formats">
    <p v-if="captions" class="muted small">Captions mode applies to every selected video.</p>
    <p v-else-if="error" class="small error">{{ error }} <button type="button" class="link" @click="load">Retry</button></p>
    <p v-else-if="!table" class="muted small">Fetching formats…</p>
    <div v-else class="row" role="group" :aria-label="`Format for ${item.title}`">
      <button type="button" class="btn sm" :aria-pressed="!choice" @click="$emit('pick', null)">Same as the rest</button>
      <button v-for="r in table.rows" :key="r.quality" type="button" class="btn sm" :aria-pressed="choice?.quality === r.quality" @click="pickRow(r)">
        {{ r.quality === 'best' ? 'Best' : r.quality }}<span v-if="r.size" class="muted num">≈ {{ bytes(r.size) }}</span>
      </button>
      <button type="button" class="btn sm" :aria-pressed="choice?.mode === 'audio'" @click="$emit('pick', { mode: 'audio' })">
        Audio<span v-if="table.audio.size" class="muted num">≈ {{ bytes(table.audio.size) }}</span>
      </button>
    </div>
    <button type="button" class="link quiet" @click="$emit('details')">All formats and command</button>
  </div>
</template>

<script>
import { api } from '../lib/api'

// Shared by every row, so reopening one doesn't run yt-dlp again.
const cache = new Map()
</script>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { bytes } from '../lib/format'
import { presetRows } from '../lib/presets'

const props = defineProps({
  item: { type: Object, required: true },
  options: { type: Object, required: true },
  choice: { type: Object, default: null },
})
const emit = defineEmits(['pick', 'details'])

const captions = computed(() => props.options.mode === 'captions')
const data = ref(cache.get(props.item.url) || null)
const error = ref('')
const table = computed(() => data.value
  && presetRows(data.value.formats, data.value.video.duration || props.item.duration || 0, props.options.container))

async function load() {
  if (data.value || captions.value) return
  error.value = ''
  try {
    const result = await api(`/api/lookup?url=${encodeURIComponent(props.item.url)}`)
    if (result.kind !== 'video') throw new Error('This link is not a single video.')
    cache.set(props.item.url, result)
    data.value = result
  } catch (e) {
    error.value = e.message
  }
}
onMounted(load)

function pickRow(row) {
  emit('pick', { mode: 'video', quality: row.quality, container: row.format === 'auto' ? '' : row.format })
}
</script>

<style scoped>
.formats { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; width: 100%; padding: 4px 0 4px 24px; }
.btn[aria-pressed='true'] { background: var(--bg); border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
.error { color: var(--danger); }
</style>
