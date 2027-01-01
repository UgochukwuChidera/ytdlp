export const appVersion = '2.1.1'

export const changelog = [
  {
    version: '2.1.1',
    date: '27 Dec 2026',
    items: [
      'A taken filename now gets a number instead of the download being silently skipped.',
      'Proxy settings apply to lookups and subscriptions too.',
      'yt-dlp options and the parallel-download count survive a restart.',
      'Options that never took effect are no longer shown.',
      'A new subscription no longer shows up twice.',
      'The download button for selected videos stays on screen.',
      'Formats open under each video in a list, and each can have its own quality.',
    ],
  },
  {
    version: '2.1.0',
    date: '26 Dec 2026',
    items: ['Captions mode: download subtitles as .srt or .vtt without the video.'],
  },
  {
    version: '2.0.0',
    date: '26 Dec 2026',
    items: [
      'Rebuilt interface: the queue sits beside every screen.',
      'One lookup detects a video or a playlist and returns its formats at once.',
      'Every download shows the yt-dlp command it will run, ready to copy.',
      'The queue and library update live instead of polling.',
      'Unticking a yt-dlp option and applying now actually removes it.',
    ],
  },
  {
    version: '1.1.0',
    date: '20 Nov 2026',
    items: [
      'Download composer now separates Video and Audio output modes.',
      'Video exposes resolution and container; Audio exposes quality and format.',
      'Format picker gained loading, empty and error states plus column filters and sorting.',
      'Picked formats download exactly as chosen, with a Use/+ Audio action and a persistent selected-format notice.',
      'Added tooltips to output settings and an in-app changelog.',
    ],
  },
  {
    version: '1.0.0',
    date: 'Initial release',
    items: [
      'Metadata lookup and playlist/channel scraping.',
      'Persistent download queue with live progress and pause/resume.',
      'Library, subscriptions, yt-dlp options and managed binaries.',
    ],
  },
]
