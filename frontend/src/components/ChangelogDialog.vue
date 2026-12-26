<template>
  <Modal :open="open" label="What’s new" @close="$emit('close')">
    <div class="row">
      <h1 class="grow">What’s new</h1>
      <button type="button" class="btn sm" autofocus @click="$emit('close')">Close</button>
    </div>
    <section v-for="entry in changelog" :key="entry.version">
      <h2>{{ entry.version }} <span class="muted small">{{ entry.date }}</span></h2>
      <ul>
        <li v-for="item in entry.items" :key="item">{{ item }}</li>
      </ul>
    </section>
  </Modal>
</template>

<script setup>
import Modal from './Modal.vue'
import { changelog } from '../data/changelog'

defineProps({ open: Boolean })
defineEmits(['close'])
</script>

<style scoped>
section { margin-top: 16px; }
ul { margin: 6px 0 0; padding-left: 18px; color: var(--muted); }
</style>
