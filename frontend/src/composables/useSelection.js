import { computed, reactive } from 'vue'

// What is ticked, and any per-video format, for each list. Module state, so it
// survives leaving the screen and coming back.
const lists = reactive({})

export function useSelection(key) {
  const entry = () => {
    const id = key()
    lists[id] ||= { selected: null, choices: {} }
    return lists[id]
  }
  // `initial` is what a list shows before anyone has touched it.
  const selected = (initial = () => []) => computed({
    get: () => entry().selected ?? initial(),
    set: (value) => { entry().selected = value },
  })
  const choices = computed(() => entry().choices)

  function choose(url, choice) {
    if (choice) entry().choices[url] = choice
    else delete entry().choices[url]
  }

  // Done with a selection: the formats picked for it go too.
  function clear() {
    Object.assign(entry(), { selected: [], choices: {} })
  }

  return { selected, choices, choose, clear }
}
