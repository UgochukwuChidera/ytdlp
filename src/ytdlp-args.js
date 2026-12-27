import path from 'path';

export const DEFAULT_VIDEO_QUALITY = '1080p';

const QUALITY_MAP = {
    best: { pair: 'bestvideo+bestaudio', single: 'best' },
    '2160p': { pair: 'bestvideo[height<=2160]+bestaudio', single: 'best[height<=2160]' },
    '1440p': { pair: 'bestvideo[height<=1440]+bestaudio', single: 'best[height<=1440]' },
    '1080p': { pair: 'bestvideo[height<=1080]+bestaudio', single: 'best[height<=1080]' },
    '720p': { pair: 'bestvideo[height<=720]+bestaudio', single: 'best[height<=720]' },
    '480p': { pair: 'bestvideo[height<=480]+bestaudio', single: 'best[height<=480]' },
    '360p': { pair: 'bestvideo[height<=360]+bestaudio', single: 'best[height<=360]' },
};

export const QUALITY_CHOICES = Object.keys(QUALITY_MAP);

// Stream extensions that can be merged into each output container. mkv is a
// merge target only, so its streams keep their native codecs (h264/av1 +
// aac/opus) instead of being constrained.
const CONTAINER_STREAMS = {
    mp4: { video: 'mp4', audio: 'm4a' },
    webm: { video: 'webm', audio: 'webm' },
};

export const DANGEROUS_FLAGS = [
    '--exec',
    '--exec-before-download',
    '--postprocessor-args',
    '--ppa',
    '--external-downloader',
    '--external-downloader-args',
    '--downloader',
    '--downloader-args',
    '--ffmpeg-location',
    '--config-location',
    '--paths',
    '-P',
    '-o',
    '--download-archive',
    '--cookies',
    '--cookies-from-browser',
    '--cache-dir',
    '--force-overwrites',
    '--enable-file-urls',
    '--no-check-certificate',
];

// Single-character shorts that yt-dlp accepts with an ATTACHED value as one
// argv token ("-o/tmp/evil.bin"), which never matches the "df + '='" check.
const DANGEROUS_SHORTS = ['-o', '-P'];

export const ALLOWED_FORMATS = ['mp4', 'webm', 'mkv'];
export const ALLOWED_AUDIO_FORMATS = ['mp3', 'm4a', 'opus', 'flac', 'wav'];
// yt-dlp accepts 0 (best) through 10 (worst), or an explicit bitrate.
export const ALLOWED_AUDIO_QUALITIES = ['0', '128K', '192K', '256K', '320K'];
export const ALLOWED_SUB_FORMATS = ['srt', 'vtt'];
const DEFAULT_OUTPUT_TEMPLATE = '%(title)s.%(ext)s';

// Machine-readable markers so progress can be parsed without scraping the
// human-readable bar. `--progress-template` reports exact byte counts for the
// current file; the `before_dl` print reports the planned size of the whole
// job (the sum of both streams when yt-dlp is going to merge).
export const PROGRESS_MARKER = '__YTDLP_PROGRESS__';
export const TOTAL_MARKER = '__YTDLP_TOTAL__';
export const PROGRESS_TEMPLATE =
    `download:${PROGRESS_MARKER}|%(progress.downloaded_bytes)s|%(progress.total_bytes)s` +
    `|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s` +
    `|%(progress.fragment_index)s|%(progress.fragment_count)s|%(progress.status)s`;
export const TOTAL_TEMPLATE =
    `before_dl:${TOTAL_MARKER}|%(filesize)s|%(filesize_approx)s` +
    `|%(requested_formats.0.filesize)s|%(requested_formats.0.filesize_approx)s` +
    `|%(requested_formats.1.filesize)s|%(requested_formats.1.filesize_approx)s`;

const SIZE_UNITS = {
    B: 1,
    KB: 1024,
    KIB: 1024,
    MB: 1024 ** 2,
    MIB: 1024 ** 2,
    GB: 1024 ** 3,
    GIB: 1024 ** 3,
    TB: 1024 ** 4,
    TIB: 1024 ** 4,
};

function parseSize(value, unit) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.round(n * (SIZE_UNITS[String(unit || 'B').toUpperCase()] || 1));
}

function parseCount(value) {
    if (value == null || value === '' || value === 'NA') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

export function normalizeVideoUrl(url) {
    if (typeof url !== 'string' || !url.trim()) return null;
    let value = url.trim();
    if (value.startsWith('-')) return null;
    if (value.startsWith('//')) {
        value = `https:${value}`;
    } else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
        value = `https://${value}`;
    }
    try {
        const parsed = new URL(value);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
        return parsed.toString();
    } catch {
        return null;
    }
}

export function isValidVideoUrl(url) {
    return normalizeVideoUrl(url) !== null;
}

// Output templates must not escape the downloads directory.
export function sanitizeOutputTemplate(tpl) {
    if (typeof tpl !== 'string' || !tpl.trim()) return null;
    if (tpl.includes('/') || tpl.includes('\\') || tpl.includes('..')) return null;
    return tpl;
}

export function sanitizeFormatSelector(selector) {
    if (typeof selector !== 'string') return null;
    const value = selector.trim();
    if (!value || value.startsWith('-') || /\s/.test(value)) return null;
    return value;
}

// A comma-separated list of language codes or patterns ("en", "en.*,fr").
export function sanitizeSubLangs(value) {
    if (typeof value !== 'string') return null;
    const langs = value.replace(/\s+/g, '');
    if (!langs || langs.length > 100 || langs.startsWith('-')) return null;
    return /^[A-Za-z0-9_.*-]+(,[A-Za-z0-9_.*-]+)*$/.test(langs) ? langs : null;
}

// yt-dlp exits successfully when a video has no captions in the asked-for
// language, so the only proof that something was saved is in its output.
export function captionFile(stdout, subFormat) {
    const written = String(stdout).match(/Writing video subtitles to: (.+)/);
    const present = String(stdout).match(/Video subtitle (.+) is already present/);
    if (!written) return present ? present[1].trim() : null;
    const format = ALLOWED_SUB_FORMATS.includes(subFormat) ? subFormat : 'srt';
    return path.basename(written[1].trim()).replace(/\.[^.]+$/, `.${format}`);
}

export function isDangerousFlag(flag) {
    if (typeof flag !== 'string') return true;
    if (flag === '--') return true;
    if (DANGEROUS_SHORTS.some(df => flag === df) || /^-[oP]\S/.test(flag)) return true;
    // Attached-value long form ("--paths=/x") is already covered by "df + '='".
    return DANGEROUS_FLAGS.some(df => flag === df || flag.startsWith(df + '='));
}

// extraArgs: array of raw argv strings, or object { flag: true | value }.
// Returns a safe argv list with dangerous flags (and their value args) removed.
export function filterExtraArgs(extraArgs) {
    if (!extraArgs) return [];
    let entries;
    if (Array.isArray(extraArgs)) {
        entries = extraArgs.filter(e => typeof e === 'string');
    } else if (typeof extraArgs === 'object') {
        entries = Object.entries(extraArgs)
            .filter(([k, v]) => typeof k === 'string' && (v === true || (v !== false && v != null)))
            .map(([k, v]) => v === true ? k : [k, String(v)])
            .flat();
    } else {
        return [];
    }
    const filtered = [];
    for (let i = 0; i < entries.length; i++) {
        const flag = entries[i];
        if (isDangerousFlag(flag)) {
            // A bare dangerous flag may be followed by its value argument; skip it too.
            if (typeof entries[i + 1] === 'string' && !entries[i + 1].startsWith('-')) i++;
            continue;
        }
        filtered.push(flag);
    }
    return filtered;
}

export function buildQualityArgs({ format, quality, audioOnly, audioFormat, audioQuality, formatSelector, outputTemplate, captionsOnly, subLangs, subFormat, autoSubs }, { binDir, downloadsDir, extraArgs = [] }) {
    const args = ['--no-warnings', '--ffmpeg-location', binDir, '-P', downloadsDir];
    const tpl = sanitizeOutputTemplate(outputTemplate) || DEFAULT_OUTPUT_TEMPLATE;
    const container = ALLOWED_FORMATS.includes(format) ? format : null;
    const explicitFormat = sanitizeFormatSelector(formatSelector);

    if (captionsOnly) {
        args.push('--skip-download', '--write-subs');
        if (autoSubs === true) args.push('--write-auto-subs');
        args.push('--sub-langs', sanitizeSubLangs(subLangs) || 'en');
        args.push('--convert-subs', ALLOWED_SUB_FORMATS.includes(subFormat) ? subFormat : 'srt');
        args.push('-o', tpl, ...extraArgs);
        return args;
    }

    if (explicitFormat) {
        // An explicitly chosen yt-dlp format wins over every preset.
        args.push(...extraArgs);
        args.push('-f', explicitFormat);
    } else if (audioOnly) {
        args.push('--extract-audio');
        args.push('--audio-format', ALLOWED_AUDIO_FORMATS.includes(audioFormat) ? audioFormat : 'mp3');
        if (ALLOWED_AUDIO_QUALITIES.includes(audioQuality)) {
            args.push('--audio-quality', audioQuality);
        }
    } else if (quality || container) {
        // Always prefer the separate video + audio streams: a constrained
        // pair first (when a container is requested), then the unconstrained
        // best pair, and only then the single progressive file as a last
        // resort. Without this, e.g. mp4 would request bestaudio[ext=mp4]
        // (which does not exist) and silently fall back to a combined stream.
        const { pair, single } = QUALITY_MAP[quality] || QUALITY_MAP.best;
        const streams = container && CONTAINER_STREAMS[container];
        const selectors = [];
        if (streams) {
            selectors.push(
                pair
                    .replaceAll('bestvideo', `bestvideo[ext=${streams.video}]`)
                    .replaceAll('bestaudio', `bestaudio[ext=${streams.audio}]`),
            );
        }
        selectors.push(pair, single);
        args.push('-f', selectors.join('/'));
        if (container) {
            args.push('--merge-output-format', container);
        }
    } else {
        args.push('-f', fallbackFormatSelector(DEFAULT_VIDEO_QUALITY));
    }
    args.push('-o', tpl);
    if (!explicitFormat) args.push(...extraArgs);
    return args;
}

export function fallbackFormatSelector(quality) {
    const preset = QUALITY_MAP[quality] || QUALITY_MAP[DEFAULT_VIDEO_QUALITY];
    const selectors = [
        preset.pair.replace('bestvideo', 'bestvideo*'),
        preset.single,
    ];
    if (!selectors.includes('bestvideo*+bestaudio')) selectors.push('bestvideo*+bestaudio');
    if (!selectors.includes('best')) selectors.push('best');
    return selectors.join('/');
}

// Extract the final output filename from yt-dlp stdout (--print after_move:filename).
// Progress/status lines like "[download] 100% of ..." and our structured
// markers are ignored.
export function extractFilename(stdout) {
    const lines = String(stdout).split('\n').map(l => l.trim()).filter(Boolean);
    const candidates = lines.filter(l =>
        !l.startsWith('[') &&
        !l.startsWith(PROGRESS_MARKER) &&
        !l.startsWith(TOTAL_MARKER));
    const line = candidates.length ? candidates[candidates.length - 1] : '';
    return path.basename(line);
}

// One yt-dlp run usually fetches SEVERAL files in sequence (video-only
// stream, then the audio stream, for a merge). Each file reports its own
// 0-100%, so raw per-file progress would make the bar jump 100 -> 0 mid-job.
// This tracker watches "[download] Destination:" / "has already been
// downloaded" lines to know which file is being fetched and scales progress
// across all of them (monotonic, capped at 99 until the run completes).
//
// It also learns the size of the download so the UI can show "316 MB / 703 MB".
// `before_dl` reports the planned size of the whole job (the sum of both
// streams when merging); `--progress-template` reports exact per-file byte
// counts, speed and ETA. The human-readable progress lines are still parsed as
// a fallback when the template is unavailable.
//
// Fragmented downloads (HLS/DASH) are trickier: their "[download] x%" lines
// show the CURRENT FRAGMENT's percentage, not the file's — and the percent
// wobbles back and forth because the fragment's total size is only an
// estimate ("of ~795.33KiB"). Those lines carry "(frag N/M)", so the file
// percentage is derived from the fragment position: (N + p/100) / (M + 1).
export function createProgressTracker(job, expectedFiles) {
    let seenFiles = 0;
    let currentFile = 0;
    let structuredMode = false;
    let completedBytes = 0;
    let currentBytes = 0;
    let currentFileTotal = 0;
    const fileTotals = new Map();
    const plannedFileBytes = [];
    let plannedBytes = Number.isFinite(job.totalBytes) && job.totalBytes > 0 ? job.totalBytes : 0;

    const observedTotal = () => {
        if (plannedBytes > 0) return plannedBytes;
        let sum = 0;
        for (const size of fileTotals.values()) sum += size;
        return sum;
    };

    const publishBytes = () => {
        const total = observedTotal();
        const downloaded = completedBytes + currentBytes;
        job.downloadedBytes = Math.max(0, Math.round(total > 0 ? Math.min(downloaded, total) : downloaded));
        if (total > 0) job.totalBytes = Math.round(total);
        return total;
    };

    const computeOverall = (filePct) => {
        const downloaded = completedBytes + currentBytes;
        let pct;
        if (plannedBytes > 0) {
            // The planned total covers every file, so aggregate bytes are a
            // truer overall percentage than the per-file heuristic.
            pct = (Math.min(downloaded, plannedBytes) / plannedBytes) * 100;
        } else {
            pct = ((currentFile + (filePct ?? 0) / 100) / expectedFiles) * 100;
        }
        return Math.min(99, Math.max(0, Math.floor(pct)));
    };

    const advanceFile = (count, creditedBytes = currentBytes) => {
        completedBytes += creditedBytes;
        currentBytes = 0;
        currentFileTotal = 0;
        seenFiles += count;
        currentFile = Math.max(0, seenFiles - 1);
        job.fileIndex = Math.min(currentFile + 1, expectedFiles);
    };

    // Structured progress reports a `finished` event for every file — even one
    // that was already on disk — so in that mode boundaries come from those
    // events rather than from Destination lines.
    const finishFile = (bytes) => {
        const finalBytes = bytes > 0 ? bytes : currentBytes;
        completedBytes += finalBytes;
        currentBytes = 0;
        currentFileTotal = 0;
        currentFile = Math.min(currentFile + 1, expectedFiles);
        seenFiles = currentFile;
        job.fileIndex = Math.min(currentFile + 1, expectedFiles);
    };

    return (text) => {
        let changed = false;

        for (const rawLine of String(text ?? '').split('\n')) {
            const line = rawLine.trim();
            if (!line) continue;

            if (line.startsWith(`${TOTAL_MARKER}|`)) {
                structuredMode = true;
                const parts = line.split('|');
                const total = parseCount(parts[1]) ?? parseCount(parts[2]);
                if (total && total > 0) {
                    plannedBytes = Math.max(plannedBytes, total);
                    job.totalBytes = Math.round(plannedBytes);
                    changed = true;
                }
                // Per-stream sizes let a resumed job credit a stream that was
                // "already downloaded" before its progress events appear.
                for (let i = 0; i < 2; i++) {
                    const size = parseCount(parts[3 + i * 2]) ?? parseCount(parts[4 + i * 2]);
                    if (size && size > 0) plannedFileBytes[i] = size;
                }
                continue;
            }

            if (line.startsWith(`${PROGRESS_MARKER}|`)) {
                structuredMode = true;
                const parts = line.split('|');
                const downloaded = parseCount(parts[1]);
                const total = parseCount(parts[2]) ?? parseCount(parts[3]);
                const speed = parseCount(parts[4]);
                const eta = parseCount(parts[5]);
                const status = parts[8];

                if (downloaded != null) {
                    currentBytes = Math.max(0, downloaded);
                    changed = true;
                }
                if (total != null && total > 0) {
                    currentFileTotal = total;
                    fileTotals.set(currentFile, total);
                    changed = true;
                }

                const finished = status === 'finished';
                if (finished) {
                    job.speed = undefined;
                    job.eta = undefined;
                } else {
                    job.speed = speed != null && speed > 0 ? speed : undefined;
                    job.eta = eta != null && eta >= 0 ? eta : undefined;
                }

                const finishedBytes = finished
                    ? (downloaded ?? currentFileTotal ?? currentBytes)
                    : currentBytes;
                if (finished) finishFile(finishedBytes);
                publishBytes();
                const filePct = currentFileTotal > 0 ? (currentBytes / currentFileTotal) * 100 : null;
                const overall = computeOverall(filePct);
                if (overall > job.progress) {
                    job.progress = overall;
                    changed = true;
                }
                continue;
            }

            if (/\[download\]\s+Destination:/.test(line)) {
                // In structured mode the next `finished` event marks the
                // boundary; Destination is only used by the fallback parser.
                if (!structuredMode) {
                    advanceFile(1);
                    changed = true;
                }
                continue;
            }

            if (/\[download\]\s+.* has already been downloaded/.test(line)) {
                if (!structuredMode) {
                    const credited = currentBytes > 0 ? currentBytes : (plannedFileBytes[currentFile] || 0);
                    advanceFile(1, credited);
                    changed = true;
                }
                continue;
            }

            let filePct = null;
            const fragMatch = line.match(/\[download\]\s+(\d+\.?\d*)%.*?\(frag\s+(\d+)\/(\d+)\)/);
            if (fragMatch) {
                const n = parseInt(fragMatch[2], 10);
                const total = parseInt(fragMatch[3], 10) + 1;
                filePct = ((n + parseFloat(fragMatch[1]) / 100) / total) * 100;
            } else {
                const pctMatch = line.match(/\[download\]\s+(\d+\.?\d*)%/);
                if (pctMatch) filePct = parseFloat(pctMatch[1]);
            }

            const sizeMatch = line.match(/\[download\]\s+(\d+\.?\d*)%\s+of\s+~?\s*([\d.]+)\s*([KMGTP]?i?B)/i);
            if (filePct == null && !sizeMatch) continue;

            if (sizeMatch) {
                const total = parseSize(sizeMatch[2], sizeMatch[3]);
                if (total > 0) {
                    currentFileTotal = total;
                    fileTotals.set(currentFile, total);
                    if (filePct != null) currentBytes = Math.round((total * filePct) / 100);
                    changed = true;
                }
            }

            publishBytes();
            const overall = computeOverall(filePct);
            if (overall > job.progress) {
                job.progress = overall;
                changed = true;
            }
        }

        return changed;
    };
}
