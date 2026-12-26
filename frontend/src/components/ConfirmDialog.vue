<template>
  <Modal :open="Boolean(dialog)" :label="dialog?.title" @close="resolveDialog(false)">
    <template v-if="dialog">
      <h1>{{ dialog.title }}</h1>
      <p class="muted message">{{ dialog.message }}</p>
      <div class="row end">
        <button type="button" class="btn" autofocus @click="resolveDialog(false)">{{ dialog.cancelLabel }}</button>
        <button type="button" class="btn primary" :class="{ destructive: dialog.danger }" @click="resolveDialog(true)">{{ dialog.confirmLabel }}</button>
      </div>
    </template>
  </Modal>
</template>

<script setup>
import Modal from './Modal.vue'
import { useDialog } from '../composables/useDialog'

const { dialog, resolveDialog } = useDialog()
</script>

<style scoped>
.message { margin: 6px 0 18px; overflow-wrap: anywhere; }
.end { justify-content: flex-end; }
.destructive, .destructive:hover:not(:disabled) { background: var(--danger); border-color: var(--danger); color: var(--bg); }
</style>
