<template>
  <header class="top">
    <router-link to="/download" class="brand">yt-dlp</router-link>
    <form class="lookup" role="search" @submit.prevent="submit">
      <input ref="urlInput" v-model="input" type="text" inputmode="url" placeholder="Paste a video, playlist or channel link" aria-label="Link" spellcheck="false" autocomplete="off">
      <button type="submit" class="btn primary" :disabled="!input.trim()">Look up <span class="hide-narrow" aria-hidden="true">↵</span></button>
    </form>
    <nav aria-label="Primary">
      <router-link v-for="[path, label] in NAV" :key="path" :to="path">
        {{ label }}
        <span v-if="path === '/settings' && missing" class="dot" title="Binaries missing"></span>
      </router-link>
    </nav>
    <button type="button" class="theme" :aria-label="dark ? 'Use light theme' : 'Use dark theme'" :title="dark ? 'Light theme' : 'Dark theme'" @click="toggleTheme">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <path v-if="dark" d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" />
        <path v-else d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" stroke-linejoin="round" />
      </svg>
    </button>
  </header>

  <div class="body">
    <main>
      <router-view v-slot="{ Component }">
        <component :is="Component" @changelog="changelogOpen = true" />
      </router-view>
    </main>
    <QueuePanel />
  </div>

  <Toast />
  <ConfirmDialog />
  <ChangelogDialog :open="changelogOpen" @close="changelogOpen = false" />
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import ChangelogDialog from './components/ChangelogDialog.vue'
import ConfirmDialog from './components/ConfirmDialog.vue'
import QueuePanel from './components/QueuePanel.vue'
import Toast from './components/Toast.vue'
import { useFiles } from './composables/useFiles'
import { useLookup } from './composables/useLookup'
import { useQueue } from './composables/useQueue'
import { useSystem } from './composables/useSystem'

const NAV = [['/download', 'Download'], ['/library', 'Library'], ['/subscriptions', 'Subscriptions'], ['/settings', 'Settings']]

const router = useRouter()
const { input, lookup } = useLookup()
const { connect } = useQueue()
const { refresh: refreshFiles } = useFiles()
const { missing, refresh: refreshStatus } = useSystem()

const urlInput = ref(null)
const changelogOpen = ref(false)
const dark = ref(document.documentElement.classList.contains('dark'))

function submit() {
  router.push('/download')
  lookup(input.value)
}

function toggleTheme() {
  dark.value = !dark.value
  document.documentElement.classList.toggle('dark', dark.value)
  try { localStorage.setItem('darkMode', String(dark.value)) } catch {}
}

// Coming back to the window usually means "I just copied a link".
function onReturn() {
  if (document.visibilityState !== 'visible') return
  refreshFiles()
  const active = document.activeElement
  if ((!active || active === document.body) && !window.matchMedia('(pointer: coarse)').matches) urlInput.value?.focus()
}

onMounted(() => {
  connect()
  refreshStatus()
  // On a touch screen, focusing would throw the keyboard over the page.
  if (!window.matchMedia('(pointer: coarse)').matches) urlInput.value?.focus()
  window.addEventListener('focus', onReturn)
})
onUnmounted(() => window.removeEventListener('focus', onReturn))
</script>

<style scoped>
.top { position: sticky; top: 0; z-index: 30; display: flex; align-items: center; gap: 16px; height: var(--top); padding: 0 16px; background: var(--bg); border-bottom: 1px solid var(--line); }
.brand { font: 600 15px var(--mono); color: var(--text); text-decoration: none; white-space: nowrap; }
.lookup { display: flex; gap: 6px; flex: 1; min-width: 0; max-width: 640px; }
.lookup input { flex: 1; font-family: var(--mono); font-size: 12px; }
nav { display: flex; align-self: stretch; gap: 2px; margin-left: auto; }
nav a { display: flex; align-items: center; gap: 5px; padding: 0 10px; color: var(--muted); text-decoration: none; border-bottom: 2px solid transparent; border-top: 2px solid transparent; white-space: nowrap; }
nav a:hover { color: var(--text); }
nav a.router-link-active { color: var(--text); font-weight: 600; border-bottom-color: var(--accent); }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--danger); }
.theme { display: grid; place-items: center; width: 30px; height: 30px; flex: none; border: 0; border-radius: 6px; background: none; color: var(--muted); cursor: pointer; }
.theme:hover { color: var(--text); background: var(--side); }
.body { display: grid; grid-template-columns: minmax(0, 1fr) 320px; min-height: calc(100vh - var(--top)); }
main { padding: 20px 24px 48px; min-width: 0; }
.body > :deep(.queue) { position: sticky; top: var(--top); height: calc(100vh - var(--top)); overflow-y: auto; border-left: 1px solid var(--line); }

@media (max-width: 960px) {
  .top { flex-wrap: wrap; height: auto; gap: 0 12px; padding: 8px 16px 0; }
  .brand { order: 1; }
  .theme { order: 2; margin-left: auto; }
  .lookup { order: 3; flex: 1 0 100%; max-width: none; margin-top: 8px; }
  nav { order: 4; flex: 1 0 100%; height: 40px; margin: 4px 0 0; overflow-x: auto; }
  .body { display: block; min-height: 0; }
  main { padding: 16px; }
  .body > :deep(.queue) { position: static; height: auto; border-left: 0; border-top: 1px solid var(--line); }
}
</style>
