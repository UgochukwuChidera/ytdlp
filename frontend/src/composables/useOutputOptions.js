import { reactive } from 'vue'
import { api } from '../lib/api'

// One set of output choices per area, so switching tabs keeps what was picked.
const areas = {}

function create(area) {
  return reactive({
    area,
    mode: 'video',
    quality: '1080p',
    container: '',
    audioFormat: 'm4a',
    audioQuality: '0',
    subLang: 'en',
    subFormat: 'srt',
    autoSubs: true,
    template: '',
    touched: false,
  })
}

// Pre-fills from the saved defaults until the user picks something themselves.
async function seed(options) {
  if (options.touched) return
  try {
    const defaults = await api('/api/output-defaults')
    const key = options.area === 'home' ? 'applyDefaultsHome' : 'applyDefaultsChannels'
    if (options.touched || defaults.applyDefaults === false || defaults[key] === false) return
    options.container = defaults.videoFormat === 'auto' ? '' : defaults.videoFormat
    options.audioFormat = defaults.audioFormat
    options.quality = defaults.quality
  } catch {
    // The built-in values above are a sensible fallback.
  }
}

export function resetOutputOptions() {
  for (const options of Object.values(areas)) options.touched = false
}

export function requestBody(options) {
  const body = { area: options.area, outputTemplate: options.template.trim() || undefined }
  if (options.mode === 'audio') {
    return { ...body, audioOnly: true, audioFormat: options.audioFormat, audioQuality: options.audioQuality }
  }
  if (options.mode === 'captions') {
    return { ...body, captionsOnly: true, subLangs: options.subLang.trim() || 'en', subFormat: options.subFormat, autoSubs: options.autoSubs }
  }
  return { ...body, quality: options.quality, format: options.container || 'auto' }
}

export function useOutputOptions(area) {
  areas[area] ||= create(area)
  seed(areas[area])
  return areas[area]
}
