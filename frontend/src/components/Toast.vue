<template>
  <TransitionGroup name="toast" tag="div" class="toast-container">
    <div
      v-for="toast in toasts"
      :key="toast.id"
      class="toast"
      :class="toast.type"
    >
      <span>{{ toast.message }}</span>
      <button class="toast-close" @click="removeToast(toast.id)">&times;</button>
    </div>
  </TransitionGroup>
</template>

<script setup>
import { useToast } from '../composables/useToast'
const { toasts, removeToast } = useToast()
</script>

<style scoped>
.toast-container {
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 400px;
}
.toast {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 10px;
  background: var(--surface);
  border: 1px solid var(--line);
  box-shadow: var(--shadow);
  font-size: 13px;
  font-weight: 600;
}
.toast.info { border-left: 3px solid var(--brand); }
.toast.success { border-left: 3px solid var(--green); }
.toast.error { border-left: 3px solid var(--red); }
.toast-close {
  margin-left: auto;
  background: none;
  border: none;
  color: var(--muted);
  cursor: pointer;
  font-size: 18px;
  padding: 0 4px;
  transition: color var(--dur-1) ease, transform var(--dur-1) ease;
}
.toast-close:hover {
  color: var(--text);
  transform: scale(1.12);
}
.toast-enter-active {
  transition: opacity var(--dur-2) var(--ease-out), transform var(--dur-2) var(--ease-spring);
}
.toast-leave-active {
  transition: opacity var(--dur-1) ease-in, transform var(--dur-1) ease-in;
  position: absolute;
  right: 0;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateX(28px) scale(.96);
}
.toast-move {
  transition: transform var(--dur-2) var(--ease-out);
}
</style>
