<template>
  <div class="table-wrap">
    <div class="head row">
      <input type="checkbox" :checked="allSelected" :indeterminate.prop="modelValue.length > 0 && !allSelected" aria-label="Select all" @change="toggleAll">
      <span class="muted small">{{ modelValue.length }} of {{ items.length }} selected</span>
    </div>
    <ul>
      <li v-for="(item, i) in items" :key="item.url" :class="{ selected: chosen.has(item.url) }">
        <input type="checkbox" :id="`${uid}-${i}`" :checked="chosen.has(item.url)" @change="toggle(item.url)">
        <label :for="`${uid}-${i}`" class="thumb">
          <img v-if="thumbnail(item)" :src="thumbnail(item)" alt="" loading="lazy" referrerpolicy="no-referrer">
          <span v-if="item.duration != null" class="num">{{ duration(item.duration) }}</span>
        </label>
        <label :for="`${uid}-${i}`" class="grow">
          <span class="title">{{ item.title }}</span>
          <span v-if="item.uploader" class="muted small">{{ item.uploader }}</span>
        </label>
        <span v-if="choices[item.url] && options.mode !== 'captions'" class="chip num">{{ choiceLabel(choices[item.url]) }}</span>
        <div class="actions">
          <button type="button" class="link" @click="$emit('queue', item)">Queue</button>
          <button type="button" class="link quiet" :aria-expanded="open === item.url" @click="open = open === item.url ? '' : item.url">Formats</button>
        </div>
        <ItemFormats v-if="open === item.url" :item="item" :options="options" :choice="choices[item.url]" @pick="pick(item, $event)" @details="$emit('view', item)" />
      </li>
    </ul>
  </div>
</template>

<script setup>
import { computed, ref, useId } from 'vue'
import ItemFormats from './ItemFormats.vue'
import { choiceLabel } from '../lib/choice'
import { duration, thumbnail } from '../lib/format'

const props = defineProps({
  items: { type: Array, required: true },
  modelValue: { type: Array, required: true },
  options: { type: Object, required: true },
  choices: { type: Object, required: true },
})
const emit = defineEmits(['update:modelValue', 'queue', 'view', 'choose'])
const uid = useId()

// One panel at a time keeps the list readable.
const open = ref('')

const chosen = computed(() => new Set(props.modelValue))
const allSelected = computed(() => props.items.length > 0 && props.items.every((v) => chosen.value.has(v.url)))

function toggle(url) {
  const next = new Set(chosen.value)
  if (!next.delete(url)) next.add(url)
  emit('update:modelValue', [...next])
}

// Giving a video its own format means you want it, so it gets ticked.
function pick(item, choice) {
  emit('choose', item.url, choice)
  if (choice && !chosen.value.has(item.url)) toggle(item.url)
}

function toggleAll() {
  emit('update:modelValue', allSelected.value ? [] : props.items.map((v) => v.url))
}
</script>

<style scoped>
.head { padding: 7px 10px; border-bottom: 1px solid var(--line); }
ul { list-style: none; margin: 0; padding: 0; }
li { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 6px 10px; border-bottom: 1px solid var(--line-soft); }
li:last-child { border-bottom: 0; }
li.selected { background: var(--accent-soft); }
label { cursor: pointer; display: flex; flex-direction: column; min-width: 0; }
.title { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.thumb { position: relative; width: 80px; flex: none; aspect-ratio: 16 / 9; border-radius: 4px; background: var(--line-soft); overflow: hidden; }
.thumb img { width: 100%; height: 100%; object-fit: cover; }
.thumb span { position: absolute; right: 2px; bottom: 2px; padding: 0 3px; border-radius: 3px; background: rgb(0 0 0 / .78); color: #fff; font-size: 10px; }
.actions { display: flex; gap: 12px; }
.chip { padding: 1px 7px; border: 1px solid var(--accent); border-radius: 10px; color: var(--accent); font-size: 11px; }
@media (max-width: 600px) { .thumb { display: none; } .actions { flex-direction: column; gap: 2px; align-items: flex-end; } }
</style>
