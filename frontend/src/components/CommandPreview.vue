<template>
  <section class="preview">
    <header class="row">
      <h2 class="grow">Command</h2>
      <button type="button" class="link" :disabled="!command" @click="copyCommand">{{ copied ? 'Copied' : 'Copy' }}</button>
    </header>
    <pre v-if="error" class="error">{{ error }}</pre>
    <pre v-else tabindex="0"><span class="prompt" aria-hidden="true">$ </span>{{ display }}</pre>
  </section>
</template>

<script setup>
import { onUnmounted, ref, watch } from 'vue'
import { api } from '../lib/api'
import { copy } from '../lib/clipboard'

const props = defineProps({
  url: { type: String, required: true },
  body: { type: Object, required: true },
})

const command = ref('')
const display = ref('')
const error = ref('')
const copied = ref(false)
let timer = null
let controller = null

watch(() => JSON.stringify({ ...props.body, url: props.url }), (payload) => {
  clearTimeout(timer)
  controller?.abort()
  timer = setTimeout(async () => {
    controller = new AbortController()
    const { signal } = controller
    try {
      const data = await api('/api/preview', { method: 'POST', body: JSON.parse(payload), signal })
      command.value = data.command
      display.value = data.display
      error.value = ''
    } catch (e) {
      if (signal.aborted) return
      command.value = ''
      error.value = e.message
    }
  }, 120)
}, { immediate: true })

onUnmounted(() => {
  clearTimeout(timer)
  controller?.abort()
})

async function copyCommand() {
  copied.value = await copy(command.value)
  setTimeout(() => { copied.value = false }, 1500)
}
</script>

<style scoped>
.preview { border: 1px solid var(--line-soft); border-radius: 8px; background: var(--side); }
header { padding: 6px 12px; border-bottom: 1px solid var(--line-soft); }
pre { margin: 0; padding: 10px 12px; font: 12px/1.7 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; min-height: 40px; }
.prompt { color: var(--muted); user-select: none; }
.error { color: var(--danger); }
</style>
