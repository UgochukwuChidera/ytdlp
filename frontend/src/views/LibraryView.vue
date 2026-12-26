<template>
  <div class="stack">
    <header class="row">
      <h1 class="grow">Library <span class="muted small num">{{ summary }}</span></h1>
      <input v-model="query" type="search" placeholder="Search files" aria-label="Search files">
      <button type="button" class="btn" @click="refresh">Refresh</button>
      <button type="button" class="btn" @click="openFolder">Open folder</button>
    </header>

    <div v-if="selected.length" class="row">
      <span class="muted">{{ selected.length }} selected</span>
      <button type="button" class="btn sm" @click="selected.forEach(save)">Save to device</button>
      <button type="button" class="btn sm danger" @click="removeMany(selected)">Delete</button>
    </div>

    <div v-if="error" class="notice error">Couldn’t list files: {{ error }}</div>
    <div v-else-if="loading" class="empty">Loading…</div>
    <div v-else-if="!rows.length" class="empty">{{ query ? 'No files match.' : 'Finished downloads show up here.' }}</div>
    <div v-else class="table-wrap">
      <table>
        <thead>
          <tr>
            <th class="check"><input type="checkbox" :checked="allSelected" aria-label="Select all" @change="toggleAll"></th>
            <th v-for="c in COLUMNS" :key="c.key" :class="c.class" :aria-sort="ariaSort(c.key)">
              <button type="button" @click="toggleSort(c.key)">{{ c.label }}{{ sort.key === c.key ? (sort.dir > 0 ? ' ↑' : ' ↓') : '' }}</button>
            </th>
            <th><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="file in rows" :key="file.name" :class="{ selected: selected.includes(file.name) }">
            <td class="check"><input v-model="selected" type="checkbox" :value="file.name" :aria-label="`Select ${file.name}`"></td>
            <td class="name">{{ file.name }}</td>
            <td class="num right">{{ bytes(file.size) }}</td>
            <td class="num hide-narrow">{{ date(file.created) }}</td>
            <td class="right actions">
              <button type="button" class="link" @click="open(file.name)">Open</button>
              <button type="button" class="link hide-narrow" @click="save(file.name)">Save</button>
              <button type="button" class="link danger" @click="removeMany([file.name])">Delete</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-if="partial.length" class="muted small">
      {{ partial.length }} unfinished {{ partial.length === 1 ? 'file is' : 'files are' }} {{ showPartial ? 'shown' : 'hidden' }}.
      <button type="button" class="link" @click="showPartial = !showPartial">{{ showPartial ? 'Hide' : 'Show' }}</button>
    </p>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useDialog } from '../composables/useDialog'
import { useFiles } from '../composables/useFiles'
import { useToast } from '../composables/useToast'
import { api } from '../lib/api'
import { bytes, date } from '../lib/format'

const COLUMNS = [
  { key: 'name', label: 'File' },
  { key: 'size', label: 'Size', class: 'right' },
  { key: 'created', label: 'Added', class: 'hide-narrow' },
]
// What yt-dlp leaves on disk while a download is still in progress.
const PARTIAL = /\.(part|ytdl)$|\.part-Frag\d+$|\.temp\.\w+$|\.f\d+(-\w+)?\.\w+$/

const { files, loading, error, refresh } = useFiles()
const { confirmDialog } = useDialog()
const { showToast } = useToast()

const query = ref('')
const selected = ref([])
const showPartial = ref(false)
const sort = reactive({ key: 'created', dir: -1 })

onMounted(refresh)

const partial = computed(() => files.value.filter((f) => PARTIAL.test(f.name)))
const listed = computed(() => (showPartial.value ? files.value : files.value.filter((f) => !PARTIAL.test(f.name))))
const rows = computed(() => {
  const needle = query.value.trim().toLowerCase()
  const value = (f) => (sort.key === 'created' ? new Date(f.created).getTime() : f[sort.key])
  return listed.value
    .filter((f) => !needle || f.name.toLowerCase().includes(needle))
    .sort((a, b) => sort.dir * (sort.key === 'name' ? a.name.localeCompare(b.name, undefined, { numeric: true }) : value(a) - value(b)))
})
const summary = computed(() => {
  if (!listed.value.length) return ''
  const total = listed.value.reduce((sum, f) => sum + f.size, 0)
  return `${listed.value.length} ${listed.value.length === 1 ? 'file' : 'files'} · ${bytes(total)}`
})

// Never act on rows that are no longer on screen.
watch(rows, (next) => {
  const visible = new Set(next.map((f) => f.name))
  selected.value = selected.value.filter((name) => visible.has(name))
})

const allSelected = computed(() => rows.value.length > 0 && selected.value.length === rows.value.length)
const toggleAll = () => { selected.value = allSelected.value ? [] : rows.value.map((f) => f.name) }

function toggleSort(key) {
  if (sort.key === key) sort.dir = -sort.dir
  else Object.assign(sort, { key, dir: key === 'name' ? 1 : -1 })
}
const ariaSort = (key) => (sort.key !== key ? 'none' : sort.dir > 0 ? 'ascending' : 'descending')

async function post(path, body) {
  try {
    await api(path, { method: 'POST', body })
  } catch (e) {
    showToast(e.message, 'error')
  }
}
const open = (name) => post(`/api/open-file/${encodeURIComponent(name)}`, {})
const openFolder = () => post('/api/open-folder', { folder: 'downloads' })

function save(name) {
  const link = document.createElement('a')
  link.href = `/api/files/${encodeURIComponent(name)}`
  link.download = name
  link.click()
}

async function removeMany(names) {
  const targets = [...names]
  const ok = await confirmDialog({
    title: targets.length === 1 ? 'Delete this file?' : `Delete ${targets.length} files?`,
    message: targets.length === 1 ? targets[0] : 'They are removed from the downloads folder. This can’t be undone.',
    confirmLabel: 'Delete',
    danger: true,
  })
  if (!ok) return
  const results = await Promise.allSettled(targets.map((name) => api(`/api/files/${encodeURIComponent(name)}`, { method: 'DELETE' })))
  const failed = results.filter((r) => r.status === 'rejected').length
  if (failed) showToast(`Couldn’t delete ${failed} of ${targets.length}`, 'error')
  selected.value = selected.value.filter((name) => !targets.includes(name))
  refresh()
}
</script>

<style scoped>
.check { width: 34px; }
.name { overflow-wrap: anywhere; }
.actions { white-space: nowrap; }
.actions .link + .link { margin-left: 12px; }
</style>
