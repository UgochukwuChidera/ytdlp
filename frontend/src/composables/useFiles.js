import { ref } from 'vue'
import { api } from '../lib/api'

const files = ref([])
const loading = ref(true)
const error = ref('')
let timer = null

async function refresh() {
  try {
    const data = await api('/api/files')
    files.value = Array.isArray(data) ? data : []
    error.value = ''
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

// Coalesces bursts, so a large batch finishing doesn't hammer the server.
function scheduleRefresh() {
  clearTimeout(timer)
  timer = setTimeout(refresh, 600)
}

export function useFiles() {
  return { files, loading, error, refresh, scheduleRefresh }
}
