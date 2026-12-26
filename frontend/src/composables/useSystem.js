import { computed, ref } from 'vue'
import { api } from '../lib/api'

const status = ref(null)

async function refresh() {
  try {
    status.value = await api('/api/status')
  } catch {
    // Keep the last known state; the next visit to Settings tries again.
  }
}

const missing = computed(() => Boolean(status.value?.binaries?.some((b) => b.name !== 'ffprobe' && !b.exists)))

export function useSystem() {
  return { status, missing, refresh }
}
