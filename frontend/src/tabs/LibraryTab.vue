<template>
  <main class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">Library</div>
        <h1>Downloads at a glance.</h1>
        <p class="lede">Track active jobs, pause or cancel them, and manage the files already on disk.</p>
      </div>
    </div>

    <!-- Segmented control: Active / Ready -->
    <div class="lib-segmented" role="tablist" aria-label="Library sections">
      <button
        type="button"
        role="tab"
        class="lib-segment"
        :class="{ active: view === 'active' }"
        :aria-selected="view === 'active'"
        @click="view = 'active'"
      >
        Active
        <span class="lib-count">{{ activeCount }}</span>
      </button>
      <button
        type="button"
        role="tab"
        class="lib-segment"
        :class="{ active: view === 'ready' }"
        :aria-selected="view === 'ready'"
        @click="view = 'ready'"
      >
        Ready
        <span class="lib-count">{{ files.length }}</span>
      </button>
    </div>

    <!-- ============ ACTIVE (queue) ============ -->
    <section v-if="view === 'active'" class="panel panel-pad">
      <div class="section-title">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M8 7h11M8 12h11M8 17h11M4 7h.01M4 12h.01M4 17h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        <h2 style="margin:0">Jobs</h2>
        <div class="filter-bar" style="margin-left:auto">
          <button
            v-for="s in statusFilters"
            :key="s.value"
            class="queue-filter-btn"
            :class="{ active: activeFilter === s.value }"
            @click="activeFilter = s.value"
          >{{ s.label }}</button>
        </div>
      </div>

      <!-- Bulk actions -->
      <div class="queue-controls" style="margin-bottom:16px">
        <div class="flex" style="gap:8px;flex-wrap:wrap">
          <button class="btn btn-sm btn-primary" @click="startAllJobs" title="Start all queued jobs now">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            Start All
          </button>
          <button class="btn btn-sm btn-warning" @click="cancelAllJobs" title="Cancel all queued and downloading jobs">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
            Cancel All
          </button>
          <button class="btn btn-sm btn-quiet" @click="clearCompleted" title="Remove all completed jobs">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
            Clear Completed
          </button>
          <button class="btn btn-sm btn-quiet" @click="clearFailed" title="Remove all failed jobs">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            Clear Failed
          </button>
          <button class="btn btn-sm btn-danger" @click="clearAll" title="Remove all jobs from the queue">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            Clear All
          </button>
        </div>
      </div>

      <Transition name="bulk">
        <div v-if="selectedJobs.length" class="bulk-bar">
        <span class="bulk-count">{{ selectedJobs.length }} selected</span>
        <div class="bulk-actions">
          <button class="btn btn-xs btn-primary" type="button" :disabled="!selectedQueuedJobs.length" @click="startSelectedJobs">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            Start
          </button>
          <button class="btn btn-xs btn-warning" type="button" :disabled="!selectedDownloadingJobs.length" @click="pauseSelectedJobs">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
            Pause
          </button>
          <button class="btn btn-xs btn-primary" type="button" :disabled="!selectedPausedJobs.length" @click="resumeSelectedJobs">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            Resume
          </button>
          <button class="btn btn-xs btn-danger" type="button" @click="removeSelectedJobs">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            Remove
          </button>
          <button class="btn btn-xs btn-quiet" type="button" @click="clearJobSelection">Clear</button>
        </div>
        </div>
      </Transition>

      <div v-if="loading && jobs.length === 0" class="loading-state">
        <div class="loader"></div>
        <p>Loading queue...</p>
        <div class="loading-skeleton" aria-hidden="true">
          <span v-for="n in 4" :key="`job-skel-${n}`" class="skeleton" :style="{ width: `${90 - n * 9}%` }"></span>
        </div>
      </div>

      <div v-else-if="filteredJobs.length === 0" class="empty-state">
        <div class="empty-icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity:0.5"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/></svg>
        </div>
        <p class="empty-title">{{ activeFilter === 'all' ? 'No jobs in queue' : `No ${activeFilter} jobs` }}</p>
        <p class="empty-copy">Downloads appear here when started.</p>
      </div>

      <div v-else class="table-wrap">
        <table>
          <thead>
            <tr>
              <th class="select-col">
                <input
                  type="checkbox"
                  class="row-check"
                  :checked="allPagedJobsSelected"
                  :indeterminate.prop="somePagedJobsSelected && !allPagedJobsSelected"
                  aria-label="Select all jobs on this page"
                  @change="toggleSelectAllJobs"
                >
              </th>
              <th
                v-for="col in jobColumns"
                :key="col.key"
                :aria-sort="jobAriaSort(col.key)"
                scope="col"
              >
                <button class="sort-btn" type="button" @click="toggleJobSort(col.key)">
                  {{ col.label }}
                  <span class="sort-indicator" aria-hidden="true">{{ jobSortIndicator(col.key) }}</span>
                </button>
              </th>
              <th style="text-align:right">Actions</th>
            </tr>
            <tr class="filter-row">
              <th class="select-col"></th>
              <th v-for="col in jobColumns" :key="`job-filter-${col.key}`">
                <input
                  v-model="jobFilters[col.key]"
                  type="text"
                  class="column-filter"
                  :placeholder="`Filter ${col.label.toLowerCase()}`"
                  :aria-label="`Filter jobs by ${col.label}`"
                >
              </th>
              <th style="text-align:right">
                <button v-if="hasActiveJobFilters" class="btn btn-quiet btn-xs" type="button" @click="clearJobFilters">
                  Clear
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(job, idx) in pagedJobs" :key="job.id || job.url" class="stagger-fade" :style="{ '--stagger': idx }" :class="{ 'row-selected': isJobSelected(job) }">
              <td class="select-col">
                <input
                  type="checkbox"
                  class="row-check"
                  :checked="isJobSelected(job)"
                  :aria-label="`Select ${job.title || job.filename || job.url}`"
                  @change="toggleJobSelection(job)"
                >
              </td>
              <td class="px-6 py-4 whitespace-nowrap text-sm font-medium max-w-xs truncate" :title="job.title || job.filename || job.url">
                {{ job.title || job.filename || job.url }}
              </td>
              <td>
                <span class="status-badge" :class="job.status || 'queued'">{{ job.status || 'queued' }}</span>
              </td>
              <td>
                <div class="progress-cell" :title="progressTitle(job)">
                  <div class="progress-bar">
                    <div
                      class="progress-fill"
                      :class="progressClass(job)"
                      :style="{ width: progressWidth(job) + '%' }"
                    ></div>
                  </div>
                  <span class="progress-text">
                    <span class="progress-pct">{{ progressText(job) }}</span>
                    <span v-if="progressSizeText(job)" class="progress-size">{{ progressSizeText(job) }}</span>
                    <span v-if="progressSpeedText(job)" class="progress-speed">{{ progressSpeedText(job) }}</span>
                  </span>
                </div>
              </td>
              <td class="actions-cell">
                <button
                  v-if="job.status === 'queued'"
                  class="btn btn-xs btn-primary"
                  @click="startAllJobs"
                  title="Start job"
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                  Start
                </button>
                <button
                  v-if="job.status === 'downloading'"
                  class="btn btn-xs btn-warning"
                  @click="pauseJob(job)"
                  title="Pause job"
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
                  Pause
                </button>
                <button
                  v-if="job.status === 'paused'"
                  class="btn btn-xs btn-primary"
                  @click="resumeJob(job)"
                  title="Resume job"
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                  Resume
                </button>
                <button
                  v-if="job.error && job.status === 'failed'"
                  class="btn btn-xs btn-danger"
                  @click="copyError(job)"
                  title="Click to copy error message"
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                  Error
                </button>
                <button
                  class="btn btn-xs btn-danger"
                  @click="removeJob(job)"
                  title="Remove job"
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                  Remove
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="filteredJobs.length > jobsPerPage" class="pagination">
        <span class="pagination-info">Showing {{ jobRange.start }}–{{ jobRange.end }} of {{ filteredJobs.length }}</span>
        <div class="pagination-controls">
          <button class="btn btn-xs" type="button" :disabled="jobPage <= 1" @click="jobPage--">Prev</button>
          <span class="pagination-page">Page {{ jobPage }} / {{ jobPageCount }}</span>
          <button class="btn btn-xs" type="button" :disabled="jobPage >= jobPageCount" @click="jobPage++">Next</button>
        </div>
      </div>
    </section>

    <!-- ============ READY (files on disk) ============ -->
    <section v-else class="panel panel-pad">
      <div class="section-title">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path d="M3 7h7l2 2h9v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
        </svg>
        <h2 style="margin:0">Downloaded Files</h2>
        <div class="ready-actions">
          <button class="btn btn-quiet" type="button" :disabled="filesLoading" title="Refresh downloaded files" @click="fetchFiles">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" :class="{ spinning: filesLoading }"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
          </button>
          <button class="btn btn-quiet" type="button" title="Open downloads folder" @click="openDownloadsFolder">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 7h7l2 2h9v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg>
          </button>
        </div>
      </div>
      <div class="files-toolbar">
        <input type="text" v-model="search" placeholder="Search downloaded files..." autocomplete="off" class="files-search">
        <BaseSelect
          id="files-per-page"
          :model-value="filesPerPage"
          :options="perPageOptions"
          aria-label="Files per page"
          @change="value => { filesPerPage = Number(value); filePage = 1 }"
        />
      </div>
      <Transition name="bulk">
        <div v-if="selectedFiles.length" class="bulk-bar">
        <span class="bulk-count">{{ selectedFiles.length }} selected</span>
        <div class="bulk-actions">
          <button class="btn btn-xs btn-quiet" type="button" @click="openSelectedFiles">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
            Open
          </button>
          <button class="btn btn-xs btn-quiet" type="button" @click="saveSelectedFiles">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Save to device
          </button>
          <button class="btn btn-xs btn-danger" type="button" @click="deleteSelectedFiles">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            Delete
          </button>
          <button class="btn btn-xs btn-quiet" type="button" @click="clearFileSelection">Clear</button>
        </div>
        </div>
      </Transition>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th class="select-col">
                <input
                  type="checkbox"
                  class="row-check"
                  :checked="allPagedFilesSelected"
                  :indeterminate.prop="somePagedFilesSelected && !allPagedFilesSelected"
                  aria-label="Select all files on this page"
                  @change="toggleSelectAllFiles"
                >
              </th>
              <th
                v-for="col in fileColumns"
                :key="col.key"
                :aria-sort="fileAriaSort(col.key)"
                scope="col"
              >
                <button class="sort-btn" type="button" @click="toggleFileSort(col.key)">
                  {{ col.label }}
                  <span class="sort-indicator" aria-hidden="true">{{ fileSortIndicator(col.key) }}</span>
                </button>
              </th>
              <th style="text-align:right">Action</th>
            </tr>
            <tr class="filter-row">
              <th class="select-col"></th>
              <th v-for="col in fileColumns" :key="`file-filter-${col.key}`">
                <input
                  v-model="fileFilters[col.key]"
                  type="text"
                  class="column-filter"
                  :placeholder="`Filter ${col.label.toLowerCase()}`"
                  :aria-label="`Filter files by ${col.label}`"
                >
              </th>
              <th style="text-align:right">
                <button v-if="hasActiveFileFilters" class="btn btn-quiet btn-xs" type="button" @click="clearFileFilters">
                  Clear
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(file, idx) in pagedFiles" :key="file.name" class="stagger-fade" :style="{ '--stagger': idx }" :class="{ 'row-selected': isFileSelected(file) }">
              <td class="select-col">
                <input
                  type="checkbox"
                  class="row-check"
                  :checked="isFileSelected(file)"
                  :aria-label="`Select ${file.name}`"
                  @change="toggleFileSelection(file)"
                >
              </td>
              <td>{{ file.name }}</td>
              <td>{{ formatSize(file.size) }}</td>
              <td>{{ formatDate(file.created) }}</td>
              <td style="text-align:right">
                <div class="dropdown-container" @click.stop>
                  <button class="dropdown-trigger" type="button" @click="toggleDropdown(file.name, $event)" title="More actions">...</button>
                  <div class="dropdown-menu" :class="{ open: openDropdown === file.name }" :style="openDropdown === file.name ? menuStyle : undefined">
                    <button class="dropdown-item" type="button" @click="openFile(file.name)">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                      Open
                    </button>
                    <a class="dropdown-item" :href="`/api/files/${encodeURIComponent(file.name)}`" download>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                      Save to device
                    </a>
                    <button class="dropdown-item danger" type="button" @click="deleteFile(file.name)">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                      Delete
                    </button>
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="filteredFiles.length > filesPerPage" class="pagination">
        <span class="pagination-info">Showing {{ fileRange.start }}–{{ fileRange.end }} of {{ filteredFiles.length }}</span>
        <div class="pagination-controls">
          <button class="btn btn-xs" type="button" :disabled="filePage <= 1" @click="filePage--">Prev</button>
          <span class="pagination-page">Page {{ filePage }} / {{ filePageCount }}</span>
          <button class="btn btn-xs" type="button" :disabled="filePage >= filePageCount" @click="filePage++">Next</button>
        </div>
      </div>
      <div v-if="filesError" class="empty-state">
        <p class="empty-title">Failed to load files</p>
        <p class="empty-copy">{{ filesError }}</p>
      </div>
      <div v-else-if="filesLoading && filteredFiles.length === 0" class="loading-state">
        <div class="loader"></div>
        <p>Loading files...</p>
        <div class="loading-skeleton" aria-hidden="true">
          <span v-for="n in 4" :key="`file-skel-${n}`" class="skeleton" :style="{ width: `${90 - n * 9}%` }"></span>
        </div>
      </div>
      <div v-else-if="filteredFiles.length === 0" class="empty-state">
        <div class="empty-icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" style="opacity:0.5"><path d="M3 7h7l2 2h9v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg>
        </div>
        <p class="empty-title">{{ search ? 'No matching files' : 'No downloads yet' }}</p>
        <p class="empty-copy">Completed downloads appear here.</p>
      </div>
    </section>
  </main>
</template>

<script setup>
import { ref, reactive, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useDialog } from '../composables/useDialog'
import { useLibrary } from '../composables/useLibrary'
import { useFloatingMenu } from '../composables/useFloatingMenu'
import BaseSelect from '../components/BaseSelect.vue'

const { confirmDialog } = useDialog()
const { menuStyle, positionMenu, resetMenu } = useFloatingMenu()
const {
  jobs,
  files,
  queueLoading,
  filesLoading,
  filesError,
  start,
  stop,
  refreshAll,
  fetchQueue,
  fetchFiles,
  patchFiles,
} = useLibrary()

// ── Shared view state ──
const view = ref('active')

// ══════════════ QUEUE (Active) ══════════════
const loading = computed(() => queueLoading.value && jobs.value.length === 0)
const activeFilter = ref('all')

const statusFilters = [
  { label: 'All', value: 'all' },
  { label: 'Queued', value: 'queued' },
  { label: 'Downloading', value: 'downloading' },
  { label: 'Paused', value: 'paused' },
  { label: 'Completed', value: 'completed' },
  { label: 'Failed', value: 'failed' },
]

const jobColumns = [
  { key: 'title', label: 'Title' },
  { key: 'status', label: 'Status' },
  { key: 'progress', label: 'Progress' },
]
const jobFilters = reactive(
  Object.fromEntries(jobColumns.map((col) => [col.key, ''])),
)
const jobSortKey = ref('')
const jobSortDir = ref('asc')

const hasActiveJobFilters = computed(() =>
  jobColumns.some((col) => jobFilters[col.key].trim() !== ''),
)

function jobColumnText(job, key) {
  switch (key) {
    case 'title': return job.title || job.filename || job.url || ''
    case 'status': return job.status || 'queued'
    case 'progress': return `${progressText(job)} ${progressSizeText(job)}`
    default: return ''
  }
}

function jobSortValue(job, key) {
  switch (key) {
    case 'title': return job.title || job.filename || job.url || ''
    case 'status': return job.status || 'queued'
    case 'progress': return Number(job.progress) || 0
    default: return ''
  }
}

function sortRows(rows, valueOf, key, dir) {
  const sign = dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const va = valueOf(a, key)
    const vb = valueOf(b, key)
    if (typeof va === 'number' && typeof vb === 'number') {
      return (va - vb) * sign
    }
    return String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: 'base' }) * sign
  })
}

const filteredJobs = computed(() => {
  let rows = jobs.value
  if (activeFilter.value !== 'all') {
    rows = rows.filter(j => (j.status || 'queued') === activeFilter.value)
  }
  rows = rows.filter(j => jobColumns.every((col) => {
    const needle = jobFilters[col.key].trim().toLowerCase()
    if (!needle) return true
    return jobColumnText(j, col.key).toLowerCase().includes(needle)
  }))
  if (!jobSortKey.value) return rows
  return sortRows(rows, jobSortValue, jobSortKey.value, jobSortDir.value)
})

function toggleJobSort(key) {
  if (jobSortKey.value === key) {
    jobSortDir.value = jobSortDir.value === 'asc' ? 'desc' : 'asc'
  } else {
    jobSortKey.value = key
    jobSortDir.value = 'asc'
  }
}

function jobAriaSort(key) {
  if (jobSortKey.value !== key) return 'none'
  return jobSortDir.value === 'asc' ? 'ascending' : 'descending'
}

function jobSortIndicator(key) {
  if (jobSortKey.value !== key) return '↕'
  return jobSortDir.value === 'asc' ? '↑' : '↓'
}

function clearJobFilters() {
  for (const col of jobColumns) jobFilters[col.key] = ''
}

const activeCount = computed(() =>
  jobs.value.filter(j => ['queued', 'downloading', 'paused'].includes(j.status || 'queued')).length
)

// ── Jobs pagination ──
const jobsPerPage = 8
const jobPage = ref(1)
const jobPageCount = computed(() =>
  Math.max(1, Math.ceil(filteredJobs.value.length / jobsPerPage))
)
const pagedJobs = computed(() => {
  const startIdx = (jobPage.value - 1) * jobsPerPage
  return filteredJobs.value.slice(startIdx, startIdx + jobsPerPage)
})
const jobRange = computed(() => {
  if (filteredJobs.value.length === 0) return { start: 0, end: 0 }
  const start = (jobPage.value - 1) * jobsPerPage + 1
  return { start, end: Math.min(start + jobsPerPage - 1, filteredJobs.value.length) }
})
watch(jobPageCount, (count) => {
  if (jobPage.value > count) jobPage.value = count
})
watch(jobFilters, () => {
  jobPage.value = 1
  clearJobSelection()
})
watch([jobSortKey, jobSortDir], () => clearJobSelection())

// ── Job multi-select ──
function jobKey(job) {
  return job.id || job._id || job.url
}

const selectedJobIds = ref(new Set())
const selectedJobs = computed(() => jobs.value.filter(j => selectedJobIds.value.has(jobKey(j))))
const selectedQueuedJobs = computed(() => selectedJobs.value.filter(j => (j.status || 'queued') === 'queued'))
const selectedDownloadingJobs = computed(() => selectedJobs.value.filter(j => j.status === 'downloading'))
const selectedPausedJobs = computed(() => selectedJobs.value.filter(j => j.status === 'paused'))
const allPagedJobsSelected = computed(() =>
  pagedJobs.value.length > 0 && pagedJobs.value.every(j => selectedJobIds.value.has(jobKey(j)))
)
const somePagedJobsSelected = computed(() => pagedJobs.value.some(j => selectedJobIds.value.has(jobKey(j))))

function isJobSelected(job) {
  return selectedJobIds.value.has(jobKey(job))
}

function toggleJobSelection(job) {
  const next = new Set(selectedJobIds.value)
  const key = jobKey(job)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  selectedJobIds.value = next
}

function toggleSelectAllJobs() {
  const next = new Set(selectedJobIds.value)
  if (allPagedJobsSelected.value) {
    pagedJobs.value.forEach(j => next.delete(jobKey(j)))
  } else {
    pagedJobs.value.forEach(j => next.add(jobKey(j)))
  }
  selectedJobIds.value = next
}

function clearJobSelection() {
  selectedJobIds.value = new Set()
}

// Progress helpers
function progressWidth(job) {
  if (!job || job.status === 'completed') return 100
  if (job.status === 'failed') return 100
  return Math.min(job.progress || 0, 100)
}

function progressText(job) {
  if (!job) return '0%'
  if (job.status === 'completed') return '100%'
  if (job.status === 'failed') return 'Failed'
  return Math.round(job.progress || 0) + '%'
}

function progressClass(job) {
  if (!job) return ''
  if (job.status === 'completed') return 'fill-completed'
  if (job.status === 'failed') return 'fill-failed'
  return 'fill-active'
}

function progressSizeText(job) {
  if (!job) return ''
  const total = Number(job.totalBytes) || 0
  if (total <= 0) return ''
  const done = Number(job.downloadedBytes) || 0
  if (job.status === 'completed' || done <= 0) return formatSize(total)
  return `${formatSize(done)} / ${formatSize(total)}`
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(seconds))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

function progressSpeedText(job) {
  if (!job || job.status !== 'downloading') return ''
  const speed = Number(job.speed) || 0
  if (speed <= 0) return ''
  const parts = [`${formatSize(speed)}/s`]
  if (Number.isFinite(job.eta) && job.eta >= 0) parts.push(`ETA ${formatDuration(job.eta)}`)
  return parts.join(' · ')
}

function progressTitle(job) {
  return progressSpeedText(job)
}

// API calls
const apiBase = ''

// --- Bulk actions ---
async function startAllJobs() {
  try {
    const res = await fetch(apiBase + '/api/download/queue/start-all', { method: 'POST' })
    if (!res.ok) throw new Error('Failed to start jobs')
    await fetchQueue({ silent: true })
  } catch (e) {
    console.error('Start all error:', e)
  }
}

async function cancelAllJobs() {
  const ok = await confirmDialog({
    title: 'Cancel all jobs?',
    message: 'Cancel all queued and downloading jobs? Downloading jobs will be paused and can be resumed.',
    confirmLabel: 'Cancel All',
    danger: true,
  })
  if (!ok) return
  try {
    const res = await fetch(apiBase + '/api/download/queue/cancel-all', { method: 'POST' })
    if (!res.ok) throw new Error('Failed to cancel jobs')
    await fetchQueue({ silent: true })
  } catch (e) {
    console.error('Cancel all error:', e)
  }
}

async function clearCompleted() {
  try {
    const res = await fetch(apiBase + '/api/download/queue/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'completed' }),
    })
    if (!res.ok) throw new Error('Failed to clear completed')
    jobs.value = jobs.value.filter(j => j.status !== 'completed')
    await fetchQueue({ silent: true })
  } catch (e) {
    console.error('Clear completed error:', e)
  }
}

async function clearFailed() {
  try {
    const res = await fetch(apiBase + '/api/download/queue/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'failed' }),
    })
    if (!res.ok) throw new Error('Failed to clear failed')
    jobs.value = jobs.value.filter(j => j.status !== 'failed')
    await fetchQueue({ silent: true })
  } catch (e) {
    console.error('Clear failed error:', e)
  }
}

async function clearAll() {
  const ok = await confirmDialog({
    title: 'Clear the queue?',
    message: 'Remove all jobs from the queue?',
    confirmLabel: 'Clear All',
    danger: true,
  })
  if (!ok) return
  try {
    const res = await fetch(apiBase + '/api/download/queue/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'all' }),
    })
    if (!res.ok) throw new Error('Failed to clear queue')
    jobs.value = []
    await fetchQueue({ silent: true })
  } catch (e) {
    console.error('Clear all error:', e)
  }
}

// --- Individual job actions ---
// Pause keeps the job in the queue (it can be resumed later) — unlike
// Remove, which deletes it entirely.
async function pauseJob(job) {
  const id = job.id || job._id
  if (!id) return
  try {
    const res = await fetch(apiBase + `/api/download/queue/cancel/${encodeURIComponent(id)}`, { method: 'POST' })
    if (!res.ok) throw new Error('Failed to pause job')
    await fetchQueue({ silent: true })
  } catch (e) {
    console.error('Pause job error:', e)
  }
}

async function resumeJob(job) {
  const id = job.id || job._id
  if (!id) return
  try {
    const res = await fetch(apiBase + `/api/download/queue/resume/${encodeURIComponent(id)}`, { method: 'POST' })
    if (!res.ok) throw new Error('Failed to resume job')
    await fetchQueue({ silent: true })
  } catch (e) {
    console.error('Resume job error:', e)
  }
}

async function removeJob(job) {
  const id = job.id || job._id
  if (!id) return
  const ok = await confirmDialog({
    title: 'Remove job?',
    message: 'Remove this job from the queue?',
    confirmLabel: 'Remove',
    danger: true,
  })
  if (!ok) return
  try {
    const res = await fetch(apiBase + `/api/download/queue/${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (!res.ok) throw new Error('Failed to remove job')
    // Remove from local state immediately
    jobs.value = jobs.value.filter(j => (j.id || j._id) !== id)
    await fetchQueue({ silent: true })
  } catch (e) {
    console.error('Remove job error:', e)
  }
}

async function copyError(job) {
  if (!job.error) return
  try {
    await navigator.clipboard.writeText(job.error)
  } catch {
    // Fallback: select text approach
    const ta = document.createElement('textarea')
    ta.value = job.error
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
  }
}

// --- Bulk job actions (operate on the current selection) ---
async function startSelectedJobs() {
  if (!selectedQueuedJobs.value.length) return
  try {
    const res = await fetch(apiBase + '/api/download/queue/start-all', { method: 'POST' })
    if (!res.ok) throw new Error('Failed to start jobs')
    await fetchQueue({ silent: true })
  } catch (e) {
    console.error('Start selected error:', e)
  }
  clearJobSelection()
}

async function pauseSelectedJobs() {
  const targets = selectedDownloadingJobs.value
  if (!targets.length) return
  await Promise.allSettled(targets.map(job => {
    const id = job.id || job._id
    return fetch(apiBase + `/api/download/queue/cancel/${encodeURIComponent(id)}`, { method: 'POST' })
  }))
  await fetchQueue({ silent: true })
  clearJobSelection()
}

async function resumeSelectedJobs() {
  const targets = selectedPausedJobs.value
  if (!targets.length) return
  await Promise.allSettled(targets.map(job => {
    const id = job.id || job._id
    return fetch(apiBase + `/api/download/queue/resume/${encodeURIComponent(id)}`, { method: 'POST' })
  }))
  await fetchQueue({ silent: true })
  clearJobSelection()
}

async function removeSelectedJobs() {
  const targets = selectedJobs.value
  if (!targets.length) return
  const ok = await confirmDialog({
    title: `Remove ${targets.length} job${targets.length === 1 ? '' : 's'}?`,
    message: 'Remove the selected jobs from the queue? This cannot be undone.',
    confirmLabel: 'Remove',
    danger: true,
  })
  if (!ok) return
  const ids = new Set(targets.map(jobKey))
  await Promise.allSettled(targets.map(job => {
    const id = job.id || job._id
    return fetch(apiBase + `/api/download/queue/${encodeURIComponent(id)}`, { method: 'DELETE' })
  }))
  jobs.value = jobs.value.filter(j => !ids.has(jobKey(j)))
  await fetchQueue({ silent: true })
  clearJobSelection()
}

// ══════════════ FILES (Ready) ══════════════
const openDropdown = ref(null)
const search = ref('')
const filesPerPage = ref(10)
const filePage = ref(1)
const perPageOptions = [10, 25, 50, 100].map(n => ({ value: n, label: `${n} per page` }))

const fileColumns = [
  { key: 'name', label: 'Filename' },
  { key: 'size', label: 'Size' },
  { key: 'date', label: 'Date' },
]
const fileFilters = reactive(
  Object.fromEntries(fileColumns.map((col) => [col.key, ''])),
)
const fileSortKey = ref('')
const fileSortDir = ref('asc')

const hasActiveFileFilters = computed(() =>
  fileColumns.some((col) => fileFilters[col.key].trim() !== ''),
)

function fileColumnText(file, key) {
  switch (key) {
    case 'name': return file.name || ''
    case 'size': return formatSize(file.size)
    case 'date': return formatDate(file.created)
    default: return ''
  }
}

function fileSortValue(file, key) {
  switch (key) {
    case 'name': return file.name || ''
    case 'size': return Number(file.size) || 0
    case 'date': return new Date(file.created).getTime() || 0
    default: return ''
  }
}

const filteredFiles = computed(() => {
  const q = search.value.trim().toLowerCase()
  let rows = files.value
  if (q) rows = rows.filter(f => (f.name || '').toLowerCase().includes(q))
  rows = rows.filter(f => fileColumns.every((col) => {
    const needle = fileFilters[col.key].trim().toLowerCase()
    if (!needle) return true
    return fileColumnText(f, col.key).toLowerCase().includes(needle)
  }))
  if (!fileSortKey.value) return rows
  return sortRows(rows, fileSortValue, fileSortKey.value, fileSortDir.value)
})

function toggleFileSort(key) {
  if (fileSortKey.value === key) {
    fileSortDir.value = fileSortDir.value === 'asc' ? 'desc' : 'asc'
  } else {
    fileSortKey.value = key
    fileSortDir.value = 'asc'
  }
}

function fileAriaSort(key) {
  if (fileSortKey.value !== key) return 'none'
  return fileSortDir.value === 'asc' ? 'ascending' : 'descending'
}

function fileSortIndicator(key) {
  if (fileSortKey.value !== key) return '↕'
  return fileSortDir.value === 'asc' ? '↑' : '↓'
}

function clearFileFilters() {
  for (const col of fileColumns) fileFilters[col.key] = ''
}

const filePageCount = computed(() =>
  Math.max(1, Math.ceil(filteredFiles.value.length / filesPerPage.value))
)
const pagedFiles = computed(() => {
  const startIdx = (filePage.value - 1) * filesPerPage.value
  return filteredFiles.value.slice(startIdx, startIdx + filesPerPage.value)
})
const fileRange = computed(() => {
  if (filteredFiles.value.length === 0) return { start: 0, end: 0 }
  const start = (filePage.value - 1) * filesPerPage.value + 1
  return { start, end: Math.min(start + filesPerPage.value - 1, filteredFiles.value.length) }
})

watch(search, () => { filePage.value = 1; clearFileSelection() })
watch(fileFilters, () => { filePage.value = 1; clearFileSelection() })
watch([fileSortKey, fileSortDir], () => clearFileSelection())
watch(filesPerPage, () => { filePage.value = 1 })
watch(filePageCount, (count) => {
  if (filePage.value > count) filePage.value = count
})
watch(activeFilter, () => clearJobSelection())
watch(view, () => {
  closeDropdown()
  clearJobSelection()
  clearFileSelection()
})

// ── File multi-select ──
const selectedFileNames = ref(new Set())
const selectedFiles = computed(() => files.value.filter(f => selectedFileNames.value.has(f.name)))
const allPagedFilesSelected = computed(() =>
  pagedFiles.value.length > 0 && pagedFiles.value.every(f => selectedFileNames.value.has(f.name))
)
const somePagedFilesSelected = computed(() => pagedFiles.value.some(f => selectedFileNames.value.has(f.name)))

function isFileSelected(file) {
  return selectedFileNames.value.has(file.name)
}

function toggleFileSelection(file) {
  const next = new Set(selectedFileNames.value)
  if (next.has(file.name)) next.delete(file.name)
  else next.add(file.name)
  selectedFileNames.value = next
}

function toggleSelectAllFiles() {
  const next = new Set(selectedFileNames.value)
  if (allPagedFilesSelected.value) {
    pagedFiles.value.forEach(f => next.delete(f.name))
  } else {
    pagedFiles.value.forEach(f => next.add(f.name))
  }
  selectedFileNames.value = next
}

function clearFileSelection() {
  selectedFileNames.value = new Set()
}

function formatSize(bytes) {
  if (!bytes || bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.max(0, Math.floor(Math.log(Math.abs(bytes)) / Math.log(1024)))
  const size = (bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0)
  return `${size} ${units[i]}`
}

function formatDate(dateStr) {
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return dateStr || 'Unknown'
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

async function toggleDropdown(name, event) {
  if (openDropdown.value === name) {
    openDropdown.value = null
    resetMenu()
    return
  }
  const trigger = event.currentTarget
  openDropdown.value = name
  await nextTick()
  positionMenu(trigger)
}

function closeDropdown() {
  if (openDropdown.value !== null) {
    openDropdown.value = null
    resetMenu()
  }
}

function openFile(name) {
  fetch(`/api/open-file/${encodeURIComponent(name)}`, { method: 'POST' })
    .then(res => {
      if (!res.ok) throw new Error('Failed to open file')
    })
    .catch(e => console.error('Open file error:', e))
  closeDropdown()
}

async function openDownloadsFolder() {
  try {
    await fetch('/api/open-folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder: 'downloads' }),
    })
  } catch (e) {
    console.error('Open folder error:', e)
  }
}

async function deleteFile(name) {
  const ok = await confirmDialog({
    title: 'Delete file?',
    message: `Delete "${name}"? This cannot be undone.`,
    confirmLabel: 'Delete',
    danger: true,
  })
  if (!ok) return
  try {
    const res = await fetch(`/api/files/${encodeURIComponent(name)}`, { method: 'DELETE' })
    if (!res.ok) throw new Error('Failed to delete file')
    patchFiles(current => current.filter(f => f.name !== name))
  } catch (e) {
    console.error('Delete error:', e)
  }
  const next = new Set(selectedFileNames.value)
  next.delete(name)
  selectedFileNames.value = next
  closeDropdown()
}

// --- Bulk file actions (operate on the current selection) ---
function openSelectedFiles() {
  selectedFiles.value.forEach(file => openFile(file.name))
  clearFileSelection()
}

function saveSelectedFiles() {
  selectedFiles.value.forEach(file => {
    const link = document.createElement('a')
    link.href = `/api/files/${encodeURIComponent(file.name)}`
    link.download = file.name
    document.body.appendChild(link)
    link.click()
    link.remove()
  })
  clearFileSelection()
}

async function deleteSelectedFiles() {
  const targets = selectedFiles.value
  if (!targets.length) return
  const ok = await confirmDialog({
    title: `Delete ${targets.length} file${targets.length === 1 ? '' : 's'}?`,
    message: 'Delete the selected files? This cannot be undone.',
    confirmLabel: 'Delete',
    danger: true,
  })
  if (!ok) return
  const names = new Set(targets.map(f => f.name))
  await Promise.allSettled(targets.map(file =>
    fetch(`/api/files/${encodeURIComponent(file.name)}`, { method: 'DELETE' })
  ))
  patchFiles(current => current.filter(f => !names.has(f.name)))
  clearFileSelection()
  closeDropdown()
}

function handleClickOutside(e) {
  if (!e.target.closest('.dropdown-container')) {
    closeDropdown()
  }
}

function handleFocus() {
  if (document.visibilityState === 'visible') refreshAll()
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') refreshAll()
}

function handleViewportChange() {
  closeDropdown()
}

// ══════════════ Lifecycle ══════════════
onMounted(() => {
  document.addEventListener('click', handleClickOutside)
  window.addEventListener('focus', handleFocus)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('scroll', handleViewportChange, true)
  window.addEventListener('resize', handleViewportChange)
  // Cache paints instantly; start() revalidates queue and files in the
  // background and keeps the file list in sync while downloads finish.
  start()
})

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
  window.removeEventListener('focus', handleFocus)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('scroll', handleViewportChange, true)
  window.removeEventListener('resize', handleViewportChange)
  stop()
})
</script>

<style scoped>
/* ── Segmented control ── */
.lib-segmented {
  display: inline-flex;
  gap: 4px;
  padding: 4px;
  margin-bottom: 18px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: color-mix(in srgb, var(--surface), var(--brand-soft) 45%);
  box-shadow: 0 2px 0 var(--line);
}
.lib-segment {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 38px;
  padding: 8px 14px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  font-size: 13px;
  font-weight: 750;
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
}
.lib-segment:hover {
  color: var(--text);
}
.lib-segment.active {
  color: #241d28;
  background: var(--accent);
  border-color: var(--line);
  box-shadow: 0 2px 0 var(--line);
}
.lib-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 21px;
  height: 18px;
  padding: 0 6px;
  border-radius: 6px;
  background: rgba(36, 29, 40, 0.09);
  color: inherit;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.lib-segment.active .lib-count {
  background: rgba(36, 29, 40, 0.16);
}

/* ── Filter bar ── */
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.queue-filter-btn {
  min-height: 32px;
  padding: 7px 11px;
  border: 1px solid var(--line-soft);
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  font-size: 11px;
  font-weight: 750;
  cursor: pointer;
  line-height: 1;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
}
.queue-filter-btn:hover {
  border-color: var(--brand);
  color: var(--text);
}
.queue-filter-btn.active {
  color: #241d28;
  border-color: var(--line);
  background: var(--accent);
}

/* ── Status badges ── */
.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 9px;
  border: 1px solid transparent;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  text-transform: capitalize;
  letter-spacing: 0.02em;
}
.status-badge.queued {
  background: var(--surface-3);
  color: var(--muted);
}
.status-badge.downloading {
  background: var(--brand-soft);
  color: var(--brand);
  border-color: color-mix(in srgb, var(--brand), transparent 78%);
}
.status-badge.completed {
  background: var(--green-soft);
  color: var(--green);
  border-color: color-mix(in srgb, var(--green), transparent 78%);
}
.status-badge.failed {
  background: var(--red-soft);
  color: var(--red);
  border-color: color-mix(in srgb, var(--red), transparent 78%);
}
.status-badge.paused {
  background: var(--amber-soft);
  color: var(--amber);
  border-color: color-mix(in srgb, var(--amber), transparent 78%);
}

/* ── Progress bar ── */
.progress-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 160px;
}
.progress-bar {
  flex: 1;
  height: 6px;
  background: var(--surface-3);
  border-radius: 999px;
  overflow: hidden;
}
.progress-fill {
  position: relative;
  overflow: hidden;
  height: 100%;
  border-radius: 999px;
  transition: width 0.4s var(--ease-out);
  background: linear-gradient(90deg, var(--brand), var(--brand-2));
}
.progress-fill.fill-active::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 20%, rgba(255,255,255,.45) 50%, transparent 80%);
  background-size: 200% 100%;
  animation: motion-shimmer 1.6s linear infinite;
  mix-blend-mode: overlay;
}
.progress-fill.fill-completed {
  background: linear-gradient(90deg, var(--green), #34d399);
}
.progress-fill.fill-failed {
  background: linear-gradient(90deg, var(--red), #f87171);
}
.progress-text {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  min-width: 84px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.progress-pct {
  font-size: 12px;
  color: var(--muted);
}
.progress-size {
  font-size: 10.5px;
  color: var(--muted);
  opacity: .75;
  white-space: nowrap;
}
.progress-speed {
  font-size: 10.5px;
  color: var(--brand);
  opacity: .9;
  white-space: nowrap;
}

/* ── Action buttons (smaller variants) ── */
.btn-sm {
  min-height: 32px;
  padding: 5px 11px;
  font-size: 12px;
  gap: 5px;
}
.btn-xs {
  min-height: 28px;
  padding: 3px 8px;
  font-size: 11px;
  gap: 4px;
  border-radius: 6px;
}
.btn-warning {
  color: var(--amber);
  border-color: color-mix(in srgb, var(--amber), transparent 65%);
  background: var(--amber-soft);
}
.btn-warning:hover {
  background: color-mix(in srgb, var(--amber-soft), black 5%);
  border-color: color-mix(in srgb, var(--amber), transparent 40%);
}
.btn-quiet {
  color: var(--muted);
  background: transparent;
  border-color: var(--line);
}
.btn-quiet:hover {
  background: var(--surface-3);
  color: var(--text);
}

/* ── Actions cell ── */
.actions-cell {
  text-align: right;
  white-space: nowrap;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 5px;
}

/* ── Queue controls row ── */
.queue-controls .btn svg {
  flex-shrink: 0;
}

/* ── Sortable / filterable table headers ── */
.sort-btn {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: inherit;
  font-weight: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
  text-align: left;
  cursor: pointer;
}
.sort-btn:hover,
.sort-btn:focus-visible {
  color: var(--text);
  outline: none;
}
.sort-indicator {
  color: var(--faint);
  font-size: 10px;
}
.sort-btn:hover .sort-indicator,
.sort-btn:focus-visible .sort-indicator {
  color: var(--brand);
}
.filter-row th {
  padding: 6px 8px;
  background: var(--surface-2);
}
.column-filter {
  width: 100%;
  min-width: 78px;
  padding: 5px 8px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 11px;
  text-transform: none;
  letter-spacing: normal;
}
.column-filter::placeholder {
  color: var(--faint);
}
.column-filter:focus {
  border-color: var(--brand);
  outline: none;
}

/* ── Multi-select ── */
.select-col {
  width: 44px;
  padding-right: 4px;
  text-align: center;
}
.row-check {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--brand);
  cursor: pointer;
  vertical-align: middle;
  transition: transform var(--dur-1) var(--ease-spring);
}
.row-check:active {
  transform: scale(.86);
}
.row-check:checked {
  animation: motion-check-pop 240ms var(--ease-spring);
}
tbody td {
  transition: background-color var(--dur-1) var(--ease-out);
}
tbody tr.row-selected td {
  background: color-mix(in srgb, var(--brand-soft), transparent 35%);
}
tbody tr.row-selected:hover td {
  background: color-mix(in srgb, var(--brand-soft), transparent 20%);
}
.bulk-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 14px;
  padding: 9px 12px;
  border: 1px solid color-mix(in srgb, var(--brand), transparent 55%);
  border-radius: var(--radius);
  background: var(--brand-soft);
}
.bulk-enter-active,
.bulk-leave-active {
  transition: opacity var(--dur-2) var(--ease-out), transform var(--dur-2) var(--ease-out);
}
.bulk-enter-from,
.bulk-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
.bulk-count {
  font-size: 12px;
  font-weight: 780;
  color: var(--brand);
  white-space: nowrap;
}
.bulk-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-left: auto;
}
.bulk-actions .btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* ── Loading state ── */
.loading-state {
  text-align: center;
  padding: 40px 0;
  color: var(--muted);
}
.loader {
  width: 24px;
  height: 24px;
  border: 2px solid var(--line);
  border-top-color: var(--brand);
  border-radius: 50%;
  animation: lib-spin 0.7s linear infinite;
  margin: 0 auto 12px;
}
@keyframes lib-spin {
  to { transform: rotate(360deg); }
}

/* ── Files toolbar & pagination ── */
.ready-actions {
  display: flex;
  gap: 6px;
  margin-left: auto;
}
.files-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
}
.files-search {
  flex: 1;
  min-width: 0;
  width: 100%;
}
.files-toolbar :deep(.select) {
  width: auto;
  flex: 0 0 auto;
  min-width: 140px;
}
.pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--line-soft);
}
.pagination-info {
  color: var(--muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.pagination-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}
.pagination-page {
  color: var(--muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.spinning {
  animation: lib-spin 0.9s linear infinite;
}

/* ── Responsive tweaks ── */
@media (max-width: 860px) {
  .lib-segmented {
    display: flex;
    width: 100%;
  }
  .lib-segment {
    flex: 1;
    justify-content: center;
  }
  .files-toolbar {
    flex-wrap: wrap;
  }
  .files-toolbar :deep(.select) {
    width: 100%;
  }
  .actions-cell {
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
  }
  .progress-cell {
    min-width: 110px;
  }
}
</style>
