import { createRouter, createWebHistory } from 'vue-router'
import DownloadView from '../views/DownloadView.vue'
import LibraryView from '../views/LibraryView.vue'
import SettingsView from '../views/SettingsView.vue'
import SubscriptionsView from '../views/SubscriptionsView.vue'

const routes = [
  { path: '/', redirect: '/download' },
  { path: '/download', name: 'download', component: DownloadView },
  { path: '/library', name: 'library', component: LibraryView },
  { path: '/subscriptions', name: 'subscriptions', component: SubscriptionsView },
  { path: '/settings', name: 'settings', component: SettingsView },
  // Old routes kept as redirects so stale bookmarks still land somewhere useful
  { path: '/queue', redirect: '/library' },
  { path: '/downloads', redirect: '/library' },
  { path: '/channels', redirect: '/subscriptions' },
  { path: '/setup', redirect: '/settings' },
  { path: '/options', redirect: '/settings' },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

export default router
