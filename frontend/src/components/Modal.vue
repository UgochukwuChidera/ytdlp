<template>
  <!-- A native <dialog> brings the focus trap, Escape and inert background. -->
  <dialog ref="el" :aria-label="label" @cancel.prevent="$emit('close')" @click.self="$emit('close')">
    <div class="body"><slot /></div>
  </dialog>
</template>

<script setup>
import { onMounted, ref, watch } from 'vue'

const props = defineProps({ open: Boolean, label: { type: String, default: '' } })
defineEmits(['close'])
const el = ref(null)

function sync() {
  if (props.open && !el.value.open) el.value.showModal()
  else if (!props.open && el.value.open) el.value.close()
}
watch(() => props.open, sync, { flush: 'post' })
onMounted(sync)
</script>

<style scoped>
dialog { width: min(440px, calc(100vw - 32px)); max-height: min(80vh, 640px); padding: 0; border: 1px solid var(--line); border-radius: 10px; background: var(--bg); color: var(--text); }
dialog::backdrop { background: rgb(0 0 0 / .4); }
.body { padding: 18px; }
</style>
