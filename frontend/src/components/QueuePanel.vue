<template>
  <aside class="queue" aria-label="Download queue">
    <header class="row">
      <h2 class="grow">Queue <span v-if="pending" class="muted num">{{ pending }}</span></h2>
      <button v-if="has('paused')" type="button" class="link" @click="resumeAll">Resume all</button>
      <button v-if="has('downloading') || has('queued')" type="button" class="link" @click="stopAll">Stop all</button>
      <button v-if="jobs.length" type="button" class="link quiet" @click="clearAll">Clear</button>
    </header>
    <p v-if="!connected" class="muted small" role="status">Reconnecting to the server…</p>
    <p v-if="!jobs.length" class="muted small">Nothing queued.</p>

    <section v-for="group in groups" :key="group.status">
      <h3 class="row">
        <span class="grow">{{ group.label }}</span>
        <button v-if="group.clearable" type="button" class="link quiet" @click="clear(group.status)">Clear</button>
      </h3>
      <ul>
        <li v-for="job in group.jobs" :key="job.id">
          <p class="truncate" :title="job.title">{{ job.title }}</p>
          <div v-if="job.status === 'downloading' || job.status === 'paused'" class="bar"><i :style="{ width: `${job.progress}%` }"></i></div>
          <p v-if="job.status === 'failed'" class="error small" :title="job.error">{{ lastLine(job.error) }}</p>
          <div class="row meta">
            <span class="grow muted small num truncate">{{ detail(job) }}</span>
            <button v-if="job.status === 'failed'" type="button" class="link" @click="retry(job)">Retry</button>
            <button v-if="job.status === 'failed'" type="button" class="link" @click="copyError(job)">Copy error</button>
            <button v-if="job.status === 'downloading'" type="button" class="icon" title="Pause" :aria-label="`Pause ${job.title}`" @click="pause(job)">
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 2h2v8H3zM7 2h2v8H7z" fill="currentColor" /></svg>
            </button>
            <button v-if="job.status === 'paused'" type="button" class="icon" title="Resume" :aria-label="`Resume ${job.title}`" @click="resume(job)">
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 2l7 4-7 4z" fill="currentColor" /></svg>
            </button>
            <button type="button" class="icon" :title="job.status === 'downloading' ? 'Cancel' : 'Remove'" :aria-label="`Remove ${job.title}`" @click="remove(job)">
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
            </button>
          </div>
        </li>
      </ul>
    </section>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { useDialog } from '../composables/useDialog'
import { useQueue } from '../composables/useQueue'
import { useToast } from '../composables/useToast'
import { copy } from '../lib/clipboard'
import { bytes, duration } from '../lib/format'

const { jobs, connected, pending, pause, resume, remove, retry, clear, pauseAll, resumeAll } = useQueue()
const { confirmDialog } = useDialog()
const { showToast } = useToast()

const GROUPS = [
  { status: 'downloading', label: 'Downloading' },
  { status: 'queued', label: 'Waiting' },
  { status: 'paused', label: 'Paused' },
  { status: 'failed', label: 'Failed', clearable: true },
  { status: 'completed', label: 'Finished', clearable: true },
]

const groups = computed(() => GROUPS
  .map((g) => {
    const list = jobs.value.filter((j) => j.status === g.status)
    // Newest first once finished; otherwise in the order they will run.
    return { ...g, jobs: g.status === 'completed' ? list.reverse() : list }
  })
  .filter((g) => g.jobs.length))

const has = (status) => jobs.value.some((j) => j.status === status)
const lastLine = (text) => String(text || 'Download failed').trim().split('\n').pop()

function detail(job) {
  if (job.status === 'completed' && job.note) return job.note
  if (job.status === 'completed' && job.options?.captionsOnly) return 'Captions saved'
  if (job.status === 'completed') return job.totalBytes ? bytes(job.totalBytes) : 'Done'
  if (job.status === 'queued') return 'Waiting for a slot'
  if (job.status === 'failed') return ''
  const percent = `${Math.round(job.progress || 0)}%`
  const parts = [job.totalBytes ? `${percent} of ${bytes(job.totalBytes)}` : percent]
  if (job.status === 'downloading') {
    if (job.speed) parts.push(`${bytes(job.speed)}/s`)
    if (job.eta != null) parts.push(duration(job.eta))
  }
  return parts.join(' · ')
}

async function copyError(job) {
  showToast(await copy(job.error || '') ? 'Error copied' : 'Couldn’t copy', 'info')
}

async function stopAll() {
  const ok = await confirmDialog({
    title: 'Stop all downloads?',
    message: 'Running downloads are paused. Waiting ones are removed from the queue.',
    confirmLabel: 'Stop all',
    danger: true,
  })
  if (ok) pauseAll()
}

async function clearAll() {
  const ok = await confirmDialog({
    title: 'Clear the queue?',
    message: 'Every entry is removed and running downloads are cancelled. Finished files stay.',
    confirmLabel: 'Clear',
    danger: true,
  })
  if (ok) clear('all')
}
</script>

<style scoped>
.queue { padding: 14px 16px; background: var(--side); }
h3 { margin: 16px 0 2px; font-size: 12px; font-weight: 500; color: var(--muted); }
ul { list-style: none; margin: 0; padding: 0; }
li { padding: 8px 0; border-bottom: 1px solid var(--line-soft); display: flex; flex-direction: column; gap: 4px; }
li:last-child { border-bottom: 0; }
.meta { gap: 8px; flex-wrap: nowrap; min-height: 20px; }
.icon { display: grid; place-items: center; width: 20px; height: 20px; flex: none; padding: 0; border: 0; border-radius: 4px; background: none; color: var(--muted); cursor: pointer; }
.icon:hover { background: var(--line-soft); color: var(--text); }
.error { color: var(--danger); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
</style>
