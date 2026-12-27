<template>
  <div class="row options" @change="options.touched = true">
    <div class="seg" role="group" aria-label="Output">
      <button type="button" :aria-pressed="options.mode === 'video'" @click="setMode('video')">Video</button>
      <button type="button" :aria-pressed="options.mode === 'audio'" @click="setMode('audio')">Audio only</button>
      <button type="button" :aria-pressed="options.mode === 'captions'" @click="setMode('captions')">Captions</button>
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
    <template v-else-if="options.mode === 'captions'">
      <label v-if="tracks?.length" class="field">Language
        <select :value="track" class="language" @change="emit('update:track', $event.target.value)">
          <optgroup v-for="group in groups" :key="group.label" :label="group.label">
            <option v-for="t in group.tracks" :key="t.lang" :value="trackKey(t)">{{ t.name }}{{ t.name === t.lang ? '' : ` (${t.lang})` }}</option>
          </optgroup>
        </select>
      </label>
      <template v-else-if="!tracks">
        <label class="field">Language <input v-model="options.subLang" type="text" class="lang mono" placeholder="en" spellcheck="false"></label>
        <label class="field"><input v-model="options.autoSubs" type="checkbox"> Include auto-generated</label>
      </template>
      <label class="field">Format
        <select v-model="options.subFormat">
          <option value="srt">srt</option>
          <option value="vtt">vtt</option>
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
import { trackKey } from '../lib/captions'

const QUALITIES = ['best', '2160p', '1440p', '1080p', '720p', '480p', '360p']
const props = defineProps({
  options: { type: Object, required: true },
  hideQuality: Boolean,
  // A single video's caption tracks; null where several videos share a choice.
  tracks: { type: Array, default: null },
  track: { type: String, default: '' },
})
const emit = defineEmits(['mode', 'update:track'])

const groups = computed(() => [
  { label: 'Uploaded', tracks: props.tracks.filter((t) => !t.auto) },
  { label: 'Auto-generated', tracks: props.tracks.filter((t) => t.auto) },
].filter((g) => g.tracks.length))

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
.language { max-width: 220px; }
.lang { width: 90px; }
</style>
