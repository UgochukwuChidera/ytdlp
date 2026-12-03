import { ref } from 'vue'

const VIEWPORT_MARGIN = 8
const TRIGGER_GAP = 4

export function useFloatingMenu() {
  const menuStyle = ref({})

  function positionMenu(trigger) {
    if (!trigger) return
    const container = trigger.closest('.dropdown-container')
    const menu = container && container.querySelector('.dropdown-menu')
    if (!menu) return

    const rect = trigger.getBoundingClientRect()
    const width = menu.offsetWidth
    const height = menu.offsetHeight

    let left = rect.right - width
    left = Math.max(VIEWPORT_MARGIN, Math.min(left, window.innerWidth - width - VIEWPORT_MARGIN))

    let top = rect.bottom + TRIGGER_GAP
    if (top + height > window.innerHeight - VIEWPORT_MARGIN) {
      top = rect.top - height - TRIGGER_GAP
    }
    top = Math.max(VIEWPORT_MARGIN, top)

    menuStyle.value = {
      position: 'fixed',
      top: `${top}px`,
      left: `${left}px`,
      right: 'auto',
    }
  }

  function resetMenu() {
    menuStyle.value = {}
  }

  return { menuStyle, positionMenu, resetMenu }
}
