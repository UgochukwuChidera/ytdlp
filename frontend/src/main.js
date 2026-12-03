import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import './assets/styles/variables.css'
import './assets/styles/base.css'
import './assets/styles/theme.css'

// Pointer-tracked sheen for cards. Updates --mx/--my only while the pointer is
// over the element so idle cards cost nothing.
const spotlight = {
  mounted(el) {
    el.classList.add('spotlight-card')
    const update = (event) => {
      const rect = el.getBoundingClientRect()
      el.style.setProperty('--mx', `${event.clientX - rect.left}px`)
      el.style.setProperty('--my', `${event.clientY - rect.top}px`)
    }
    const enter = () => el.addEventListener('pointermove', update)
    const leave = () => el.removeEventListener('pointermove', update)
    el._spotlight = { update, enter, leave }
    el.addEventListener('pointerenter', enter)
    el.addEventListener('pointerleave', leave)
  },
  unmounted(el) {
    const handlers = el._spotlight
    if (!handlers) return
    el.removeEventListener('pointermove', handlers.update)
    el.removeEventListener('pointerenter', handlers.enter)
    el.removeEventListener('pointerleave', handlers.leave)
  },
}

const app = createApp(App)
app.directive('spotlight', spotlight)
app.use(router)
app.mount('#app')
