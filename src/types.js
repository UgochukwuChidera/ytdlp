/**
 * @typedef {Object} DownloadJob
 * @property {string} id - Unique job ID
 * @property {string} url - Video/playlist URL
 * @property {string} title - Video title
 * @property {'queued'|'downloading'|'paused'|'completed'|'failed'|'removed'} status
 * @property {number} progress - 0-100
 * @property {string} [filename] - Output filename when done
 * @property {string} [error] - Error message if failed
 * @property {number} createdAt - Timestamp
 * @property {DownloadOptions} options
 *
 * @typedef {Object} DownloadOptions
 * @property {string} [format] - Video format (mp4, webm, etc)
 * @property {string} [quality] - Quality preset (best, 1080p, etc)
 * @property {boolean} [audioOnly] - Extract audio only
 * @property {string} [audioFormat] - Audio format (mp3, m4a, etc)
 * @property {string} [audioQuality] - Audio quality (0, 128K, 192K, 256K, 320K)
 * @property {string} [formatSelector] - Explicit yt-dlp format selector from List Formats
 * @property {string} [outputTemplate] - Custom output template
 * @property {Object} [extraArgs] - Additional yt-dlp flags
 *
 * @typedef {Object} ChannelSubscription
 * @property {string} id - Unique channel ID
 * @property {string} url - Normalized channel URL
 * @property {string} name - Channel name, editable by the user
 * @property {string} [avatar] - Channel avatar URL
 * @property {number} subscriberCount
 * @property {number} videoCount
 * @property {'pending'|'loading'|'ready'|'failed'} [metadataStatus] - Metadata lookup state
 * @property {boolean} [nameLocked] - Keeps a user-edited name during metadata refresh
 * @property {boolean} [avatarLocked] - Keeps a user-edited avatar during metadata refresh
 * @property {string} [externalId] - yt-dlp channel ID
 * @property {string} [lastChecked] - ISO date of last metadata refresh
 * @property {number} createdAt
 *
 * @typedef {Object} BinaryInfo
 * @property {'yt-dlp'|'ffmpeg'|'ffprobe'} name
 * @property {string} path - Full filesystem path
 * @property {string} [version] - Version string
 * @property {boolean} exists - Whether binary exists
 */

export {};
