<template>
  <div class="row options" @change="options.touched = true">
    <div class="seg" role="group" aria-label="Output">
      <button type="button" :aria-pressed="options.mode === 'video'" @click="setMode('video')">Video</button>
      <button type="button" :aria-pressed="options.mode === 'audio'" @click="setMode('audio')">Audio only</button>
    </div>
    <template v-if="options.mode === 'video'">
      <label v-if="!hideQuality" class="field">Resolution
        <select v-model="options.quality">
          <option v-for="q in QUALITIES" :key="q" :value="q">{{ q === 'best' ? 'Best available' : q }}</option>
        </select>
      </label>
      <label class="field">Container
        <select v-model="options.container">
          <option value="">Auto</option>
          <option v-for="c in ['mp4', 'webm', 'mkv']" :key="c" :value="c">{{ c }}</option>
        </select>
      </label>
    </template>
    <template v-else>
      <label class="field">Format
        <select v-model="options.audioFormat">
          <option v-for="f in ['m4a', 'mp3', 'opus', 'flac', 'wav']" :key="f" :value="f">{{ f }}</option>
        </select>
      </label>
      <label class="field">Bitrate
        <select v-model="options.audioQuality">
          <option value="0">Best</option>
          <option v-for="q in ['320K', '256K', '192K', '128K']" :key="q" :value="q">{{ parseInt(q) }} kbps</option>
        </select>
      </label>
    </template>
    <label class="field grow template">Filename
      <input v-model="options.template" type="text" class="grow mono" placeholder="%(title)s.%(ext)s" spellcheck="false">
    </label>
    <p v-if="capped" class="muted small note">YouTube has no {{ options.container }} above 1080p. Choose Auto to get the full resolution.</p>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const QUALITIES = ['best', '2160p', '1440p', '1080p', '720p', '480p', '360p']
const props = defineProps({
  options: { type: Object, required: true },
  hideQuality: Boolean,
})
const emit = defineEmits(['mode'])

// Only matters where no per-video table can say it more precisely.
const capped = computed(() => !props.hideQuality && props.options.mode === 'video' &&
  props.options.container === 'mp4' && ['best', '2160p', '1440p'].includes(props.options.quality))

function setMode(mode) {
  props.options.mode = mode
  props.options.touched = true
  emit('mode', mode)
}
</script>

<style scoped>
.options { gap: 10px 16px; }
.template { min-width: 220px; }
.note { flex-basis: 100%; }
</style>
