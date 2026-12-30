// A choice is one video's own format: { mode: 'video', quality, container } or
// { mode: 'audio' }. Without one, the video follows the options above the list.
import { requestBody } from '../composables/useOutputOptions'

// Captions mode is about the whole selection, so per-video formats don't apply.
export function bodyFor(options, choice) {
  return requestBody(choice && options.mode !== 'captions' ? { ...options, ...choice } : options)
}

export function choiceLabel(choice) {
  if (choice.mode === 'audio') return 'Audio'
  return choice.quality === 'best' ? 'Best' : choice.quality
}

// Videos that end up with identical settings go to the server in one request.
export function batches(items, options, choices) {
  const groups = new Map()
  for (const item of items) {
    const body = bodyFor(options, choices[item.url])
    const key = JSON.stringify(body)
    if (!groups.has(key)) groups.set(key, { ...body, urls: [], titles: [] })
    groups.get(key).urls.push(item.url)
    groups.get(key).titles.push(item.title)
  }
  return [...groups.values()]
}
