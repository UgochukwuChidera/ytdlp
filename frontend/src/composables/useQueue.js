import { computed, ref } from 'vue'
import { api } from '../lib/api'
import { useFiles } from './useFiles'
import { useToast } from './useToast'

// The server pushes every change over one event stream, so nothing here polls.
const jobs = ref([])
const connected = ref(true)
let source = null

function apply(job) {
  const i = jobs.value.findIndex((j) => j.id === job.id)
  if (job.status === 'removed') {
    if (i >= 0) jobs.value.splice(i, 1)
    return
  }
  const finished = job.status === 'completed' && jobs.value[i]?.status !== 'completed'
  // Updates are whole snapshots; replacing drops fields the server has cleared.
  if (i >= 0) jobs.value[i] = job
  else jobs.value.push(job)
  if (finished) useFiles().scheduleRefresh()
}

function connect() {
  if (source) return
  source = new EventSource('/api/download/queue/events')
  source.onmessage = (event) => {
    const data = JSON.parse(event.data)
    connected.value = true
    if (data.type === 'init') jobs.value = data.jobs
    else if (data.type === 'update') apply(data.job)
  }
  // EventSource reconnects by itself and gets a fresh 'init' when it does.
  source.onerror = () => { connected.value = false }
}

async function attempt(action) {
  try {
    return await action()
  } catch (e) {
    useToast().showToast(e.message, 'error')
    return null
  }
}

const post = (path, body = {}) => api(path, { method: 'POST', body })

const add = (body) => attempt(async () => {
  await post('/api/download/queue', body)
  useToast().showToast('Added to the queue', 'success')
  return true
})

// One toast for the whole selection, however many requests it takes.
const addBatches = (bodies) => attempt(async () => {
  let total = 0
  for (const body of bodies) total += (await post('/api/download/queue/batch', body)).count
  useToast().showToast(`Added ${total} to the queue`, 'success')
  return true
})

const pause = (job) => attempt(() => post(`/api/download/queue/cancel/${job.id}`))
const resume = (job) => attempt(() => post(`/api/download/queue/resume/${job.id}`))
const remove = (job) => attempt(() => api(`/api/download/queue/${job.id}`, { method: 'DELETE' }))
const clear = (status) => attempt(() => post('/api/download/queue/clear', { status }))
const pauseAll = () => attempt(() => post('/api/download/queue/cancel-all'))
const resumeAll = () => Promise.all(jobs.value.filter((j) => j.status === 'paused').map(resume))

const retry = (job) => attempt(async () => {
  // 'auto' must be explicit, or the saved default container would be applied.
  await post('/api/download/queue', { ...job.options, format: job.options.format || 'auto', url: job.url, title: job.title })
  await api(`/api/download/queue/${job.id}`, { method: 'DELETE' })
})

const pending = computed(() => jobs.value.filter((j) => ['downloading', 'queued', 'paused'].includes(j.status)).length)

export function useQueue() {
  return { jobs, connected, pending, connect, add, addBatches, pause, resume, remove, retry, clear, pauseAll, resumeAll }
}
