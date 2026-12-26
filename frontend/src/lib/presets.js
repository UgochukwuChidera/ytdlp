// Turns a raw yt-dlp format list into the short table people actually choose
// from: one row per resolution on offer, plus audio only. Sizes are estimates.
const BUCKETS = [2160, 1440, 1080, 720, 480, 360]

export const hasVideo = (f) => Boolean(f.vcodec && f.vcodec !== 'none')
export const hasAudio = (f) => Boolean(f.acodec && f.acodec !== 'none')

export function codecName(codec) {
  if (!codec || codec === 'none') return ''
  const known = [[/^(avc|h264)/, 'H.264'], [/^(vp0?9)/, 'VP9'], [/^av0?1/, 'AV1'], [/^(hev|hvc|h265)/, 'HEVC'], [/^(mp4a|aac)/, 'AAC'], [/^opus/, 'Opus'], [/^mp3/, 'MP3'], [/^vorbis/, 'Vorbis']]
  return known.find(([re]) => re.test(codec))?.[1] || codec.split('.')[0]
}

export function formatBytes(f, seconds) {
  return f?.size || f?.approxSize || (f?.tbr && seconds ? f.tbr * 125 * seconds : 0)
}

// With no container to satisfy, yt-dlp takes the highest-bitrate audio.
const AUDIO_FOR = { mp4: 'm4a', webm: 'webm' }

function best(list, ext) {
  const preferred = list.filter((f) => f.ext === ext)
  return [...(preferred.length ? preferred : list)]
    .sort((a, b) => (b.height || 0) - (a.height || 0) || (b.tbr || b.abr || 0) - (a.tbr || a.abr || 0))[0]
}

export function presetRows(formats, seconds, container) {
  const videos = formats.filter((f) => hasVideo(f) && f.height)
  const audios = formats.filter((f) => hasAudio(f) && !hasVideo(f))
  const audioFor = (ext) => best(audios, AUDIO_FOR[ext])
  const audio = audioFor('mp4')

  // `floor` is the resolution a row promises to beat. If the chosen container
  // has nothing that tall (YouTube has no MP4 above 1080p), asking for it would
  // quietly return something smaller, so that row downloads with 'auto'.
  const row = (quality, pool, floor) => {
    const constrained = container === 'mp4' || container === 'webm'
    const inContainer = !constrained || pool.some((f) => f.ext === container && f.height > floor)
    const wanted = inContainer ? container : ''
    const video = best(pool, wanted || (inContainer ? 'mp4' : ''))
    const merged = video && !hasAudio(video) ? audioFor(wanted || (inContainer ? 'mp4' : '')) : null
    const videoBytes = formatBytes(video, seconds)
    return {
      quality,
      format: wanted || 'auto',
      container: wanted || (merged && video.ext !== 'mp4' ? 'mkv/webm' : video.ext),
      video: [codecName(video.vcodec), video.fps > 30 ? `${Math.round(video.fps)} fps` : ''].filter(Boolean).join(' · '),
      audio: codecName((merged || video).acodec),
      size: videoBytes ? videoBytes + formatBytes(merged, seconds) : 0,
    }
  }

  const tallest = Math.max(0, ...videos.map((f) => f.height))
  const rows = BUCKETS
    .map((h, i) => ({ h, floor: BUCKETS[i + 1] || 0 }))
    .filter(({ h, floor }) => videos.some((f) => f.height <= h && f.height > floor))
    .map(({ h, floor }) => row(`${h}p`, videos.filter((f) => f.height <= h), floor))
  if (videos.length && (tallest > BUCKETS[0] || !rows.length)) rows.unshift(row('best', videos, BUCKETS[0]))
  return { rows, audio: { codec: codecName(audio?.acodec), size: formatBytes(audio, seconds) } }
}

// The row to highlight for a wanted quality: the same one, else the next one
// down, else the smallest there is. This matches what height<=N would pick.
export function closestQuality(rows, wanted) {
  if (!rows.length) return wanted
  const height = (q) => (q === 'best' ? Infinity : parseInt(q, 10))
  return (rows.find((r) => height(r.quality) <= height(wanted)) || rows.at(-1)).quality
}
