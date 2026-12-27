// The one place that turns a download request into a yt-dlp command line.
// The queue runs what this builds and the Download screen previews what this
// builds, so the two cannot drift apart.
import os from 'os';
import { getBinDir, resolveBinary } from './binary-manager.js';
import { DOWNLOADS_DIR } from './paths.js';
import { buildQualityArgs, filterExtraArgs, DEFAULT_VIDEO_QUALITY } from './ytdlp-args.js';
import { savedOptionsToArgs } from './saved-options.js';
import { getEffectiveDefaults } from './output-defaults.js';

// Fills in whatever the request left out from the saved download defaults.
export function resolveJobOptions(request = {}) {
    const { title, url, format, audioFormat, area, ...rest } = request;
    const effective = getEffectiveDefaults(area);
    const has = (key) => request[key] !== undefined;
    const defined = Object.fromEntries(
        Object.entries(rest).filter(([, value]) => value !== undefined),
    );
    return {
        // An explicitly sent 'auto' means "no container constraint" and must
        // not be replaced by the saved default.
        format: has('format')
            ? (format === 'auto' ? undefined : format)
            : (effective && effective.videoFormat !== 'auto' ? effective.videoFormat : undefined),
        quality: effective ? effective.quality : DEFAULT_VIDEO_QUALITY,
        audioOnly: false,
        audioFormat: has('audioFormat')
            ? audioFormat
            : (effective ? effective.audioFormat : 'm4a'),
        ...defined,
    };
}

// argv for one job, without the progress-reporting flags the queue appends.
export function buildJobArgs(options, formatSelector, downloadsDir = DOWNLOADS_DIR) {
    const extraArgs = [
        ...filterExtraArgs(options.extraArgs),
        ...savedOptionsToArgs(),
    ];
    return buildQualityArgs(
        formatSelector ? { ...options, formatSelector } : options,
        { binDir: getBinDir(), downloadsDir, extraArgs },
    );
}

export function shellQuote(arg, platform = process.platform) {
    const value = String(arg);
    if (/^[A-Za-z0-9_\-.,:/=@+~]+$/.test(value)) return value;
    if (platform === 'win32') return `"${value.replace(/"/g, '\\"')}"`;
    return `'${value.replace(/'/g, `'\\''`)}'`;
}

function shortenHome(value) {
    const home = os.homedir();
    return value === home || value.startsWith(`${home}/`) ? `~${value.slice(home.length)}` : value;
}

// `command` can be pasted into a terminal. `display` is the same thing minus
// the plumbing (warning suppression, the bundled ffmpeg location), with the
// binary and home directory shortened so it can be read at a glance.
export function previewCommand(url, request = {}) {
    const args = buildJobArgs(resolveJobOptions(request));
    const command = [resolveBinary('yt-dlp'), ...args, '--', url].map(a => shellQuote(a)).join(' ');

    const readable = [];
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--no-warnings') continue;
        if (args[i] === '--ffmpeg-location') { i++; continue; }
        readable.push(shortenHome(args[i]));
    }
    const display = ['yt-dlp', ...readable, '--', url].map(a => shellQuote(a)).join(' ');
    return { command, display };
}
