<template>
  <div class="toasts" role="status" aria-live="polite">
    <div v-for="toast in toasts" :key="toast.id" class="toast" :class="toast.type">
      <span>{{ toast.message }}</span>
      <button type="button" aria-label="Dismiss" @click="removeToast(toast.id)">×</button>
    </div>
  </div>
</template>

<script setup>
import { useToast } from '../composables/useToast'
const { toasts, removeToast } = useToast()
</script>

<style scoped>
.toasts { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: 40; display: flex; flex-direction: column; gap: 6px; width: max-content; max-width: min(420px, calc(100vw - 32px)); }
.toast { display: flex; align-items: center; gap: 12px; padding: 8px 12px; border-radius: 6px; background: var(--text); color: var(--bg); }
.toast.error { background: var(--danger); }
button { border: 0; background: none; color: inherit; cursor: pointer; font-size: 16px; line-height: 1; margin-left: auto; }
</style>
