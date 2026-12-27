import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { resolveBinary } from './binary-manager.js';
import { DOWNLOADS_DIR, BIN_DIR, DATA_DIR, ensureDir } from './paths.js';
import {
    normalizeVideoUrl,
    sanitizeOutputTemplate,
    fallbackFormatSelector,
    extractFilename,
    captionFile,
    createProgressTracker,
    PROGRESS_TEMPLATE,
    TOTAL_TEMPLATE,
} from './ytdlp-args.js';
import { resolveJobOptions, buildJobArgs } from './job-command.js';
import { downloadKey, stagingDir, publish, discard, remember, findExisting } from './library.js';

// Download jobs run in independent yt-dlp subprocesses; fill every slot by
// default so batches are not serialized. Users can pick 1–10 in Settings.
const DEFAULT_CONCURRENCY = 5;
const MAX_CONCURRENCY = 10;
const MAX_ERROR_LENGTH = 2000;
const MAX_TRACKED_JOBS = 500;
const KILL_ESCALATION_MS = 5000;

let jobs = new Map();
let activeCount = 0;
let maxConcurrency = DEFAULT_CONCURRENCY;
let progressCallbacks = [];
let jobCancelFlags = new Set();
// Identical downloads share a staging folder, so only one of them runs at once.
const activeKeys = new Set();

const QUEUE_FILE = process.env.YTDLP_QUEUE_FILE || path.join(DATA_DIR, 'queue.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'queue-settings.json');
let saveTimer = null;
let lastSavedAt = 0;

function generateId() {
    return crypto.randomUUID();
}

function serializeJobs() {
    return Array.from(jobs.values()).map((job) => {
        const { _process, _killTimer, expectedFiles, fileIndex, ...rest } = job;
        return rest;
    });
}

function saveJobs() {
    try {
        ensureDir(DATA_DIR);
        const tmp = `${QUEUE_FILE}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(serializeJobs()));
        fs.renameSync(tmp, QUEUE_FILE);
        lastSavedAt = Date.now();
    } catch (err) {
        console.error('Failed to persist download queue:', err);
    }
}

// Progress lines arrive constantly; throttle checkpointing to once a second
// while structural changes call saveJobsNow() for immediate durability.
function scheduleSave() {
    if (saveTimer) return;
    const wait = Math.max(0, 1000 - (Date.now() - lastSavedAt));
    saveTimer = setTimeout(() => {
        saveTimer = null;
        saveJobs();
    }, wait);
    if (typeof saveTimer.unref === 'function') saveTimer.unref();
}

function saveJobsNow() {
    if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
    }
    saveJobs();
}

const VALID_STATUS = new Set(['queued', 'paused', 'completed', 'failed']);

// Restore the queue from disk. A job that was mid-download when the process
// died is re-queued (yt-dlp's --continue picks up its .part files); jobs the
// user explicitly paused stay paused.
function loadPersistedJobs() {
    let raw;
    try {
        raw = JSON.parse(fs.readFileSync(QUEUE_FILE, 'utf8'));
    } catch {
        return;
    }
    if (!Array.isArray(raw)) return;

    for (const item of raw.slice(-MAX_TRACKED_JOBS)) {
        if (!item || typeof item !== 'object') continue;
        const itemUrl = normalizeVideoUrl(item.url);
        if (typeof item.id !== 'string' || !itemUrl) continue;
        const status = item.status === 'downloading' ? 'queued' : item.status;
        if (!VALID_STATUS.has(status)) continue;
        const options = item.options && typeof item.options === 'object' && !Array.isArray(item.options)
            ? { ...item.options }
            : {};
        if (options.outputTemplate && !sanitizeOutputTemplate(options.outputTemplate)) {
            delete options.outputTemplate;
        }
        jobs.set(item.id, {
            id: item.id,
            url: itemUrl,
            title: typeof item.title === 'string' ? item.title.slice(0, 300) : itemUrl,
            status,
            progress: Number.isFinite(item.progress) ? Math.min(100, Math.max(0, item.progress)) : 0,
            createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
            filename: typeof item.filename === 'string' ? item.filename : undefined,
            error: typeof item.error === 'string' ? item.error.slice(0, MAX_ERROR_LENGTH) : undefined,
            note: typeof item.note === 'string' ? item.note.slice(0, 100) : undefined,
            totalBytes: Number.isFinite(item.totalBytes) && item.totalBytes > 0 ? item.totalBytes : undefined,
            downloadedBytes: Number.isFinite(item.downloadedBytes) && item.downloadedBytes > 0 ? item.downloadedBytes : 0,
            options,
            _process: null,
        });
    }
    pruneJobs();
}

function emitProgress(job) {
    const snapshot = { ...job, options: { ...job.options } };
    delete snapshot._process;
    for (const cb of progressCallbacks) {
        try { cb(snapshot); } catch {}
    }
    scheduleSave();
}

// Only emit events for jobs that still exist in the queue, so removed/cancelled
// jobs never resurface as ghost rows in the UI.
function emitIfTracked(job) {
    if (jobs.has(job.id)) emitProgress(job);
}

// Progress regexes expect whole lines; a chunk that splits a "[download]
// Destination:" or "(frag N/M)" line would be missed. Buffer to \n boundaries
// and forward only complete lines, keeping the partial tail for next time.
function makeLineBuffer(onLines) {
    let buf = '';
    return (text) => {
        buf += text;
        const lines = buf.split('\n');
        buf = lines.pop();
        if (lines.length) onLines(lines.join('\n') + '\n');
    };
}

// SIGTERM first; if yt-dlp ignores it (stuck socket, wedged post-processor),
// escalate to SIGKILL so the job's concurrency slot is always released.
function terminateProcess(job) {
    const proc = job._process;
    if (!proc) return;
    try { proc.kill('SIGTERM'); } catch {}
    if (job._killTimer) clearTimeout(job._killTimer);
    job._killTimer = setTimeout(() => {
        try { proc.kill('SIGKILL'); } catch {}
    }, KILL_ESCALATION_MS);
    if (typeof job._killTimer.unref === 'function') job._killTimer.unref();
}

function clearKillTimer(job) {
    if (job._killTimer) {
        clearTimeout(job._killTimer);
        job._killTimer = null;
    }
}

function clampConcurrency(n) {
    return Math.max(1, Math.min(MAX_CONCURRENCY, Number(n) || DEFAULT_CONCURRENCY));
}

function loadConcurrency() {
    try {
        maxConcurrency = clampConcurrency(JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')).concurrency);
    } catch {}
}

export function setConcurrency(n) {
    maxConcurrency = clampConcurrency(n);
    try {
        ensureDir(DATA_DIR);
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify({ concurrency: maxConcurrency }));
    } catch (err) {
        console.error('Failed to save the concurrency setting:', err);
    }
    processQueue();
}

export function getConcurrency() {
    return maxConcurrency;
}

export function addJob(url, options = {}) {
    const normalizedUrl = normalizeVideoUrl(url);
    if (!normalizedUrl) {
        throw new Error('Invalid URL');
    }
    const outputTemplate = options.outputTemplate;
    if (outputTemplate && !sanitizeOutputTemplate(outputTemplate)) {
        throw new Error('Invalid output template');
    }
    ensureDir(BIN_DIR);
    const id = generateId();
    const job = {
        id,
        url: normalizedUrl,
        title: typeof options.title === 'string' ? options.title.slice(0, 300) : normalizedUrl,
        status: 'queued',
        progress: 0,
        createdAt: Date.now(),
        options: resolveJobOptions(options),
        _process: null,
    };
    jobs.set(id, job);
    pruneJobs();
    emitProgress(job);
    saveJobsNow();
    processQueue();
    return id;
}

// The jobs map is unbounded state; drop oldest terminal jobs once it grows
// beyond the cap so a spamming client can't grow memory indefinitely.
function pruneJobs() {
    if (jobs.size <= MAX_TRACKED_JOBS) return;
    const terminal = Array.from(jobs.entries())
        .filter(([, j]) => ['completed', 'failed', 'removed'].includes(j.status))
        .sort((a, b) => a[1].createdAt - b[1].createdAt);
    const toDelete = terminal.slice(0, jobs.size - MAX_TRACKED_JOBS);
    for (const [id] of toDelete) {
        jobs.delete(id);
    }
}

export function getJobs() {
    return Array.from(jobs.values()).map(j => {
        const j2 = { ...j };
        delete j2._process;
        return j2;
    });
}

export function getJob(id) {
    const job = jobs.get(id);
    if (!job) return undefined;
    const j2 = { ...job };
    delete j2._process;
    return j2;
}

export function cancelJob(id) {
    const job = jobs.get(id);
    if (!job) return false;
    if (job.status === 'queued') {
        jobs.delete(id);
        discardUnused(keyOf(job));
        emitProgress({ ...job, status: 'removed' });
        saveJobsNow();
        return true;
    }
    if (job.status === 'downloading') {
        jobCancelFlags.add(id);
        job.status = 'paused';
        emitProgress(job);
        saveJobsNow();
        terminateProcess(job);
        return true;
    }
    return false;
}

export function deleteJob(id) {
    const job = jobs.get(id);
    if (!job) return false;
    if (job.status === 'downloading') {
        jobCancelFlags.add(id);
        terminateProcess(job);
    }
    jobs.delete(id);
    // A running job's folder is removed once its process has exited.
    if (job.status !== 'downloading') discardUnused(keyOf(job));
    emitProgress({ ...job, status: 'removed' });
    saveJobsNow();
    return true;
}

function keyOf(job) {
    return downloadKey(job.url, job.options);
}

// Partial files survive while any job still wants them, so Retry can resume.
function discardUnused(key) {
    if (activeKeys.has(key)) return;
    if (Array.from(jobs.values()).some(j => j.status !== 'completed' && keyOf(j) === key)) return;
    discard(key);
}

export function clearJobs(filter) {
    const ids = Array.from(jobs.entries())
        .filter(([, j]) => !filter || filter === 'all' || j.status === filter)
        .map(([id]) => id);
    for (const id of ids) {
        deleteJob(id);
    }
    return ids.length;
}

export function resumeJob(id) {
    const job = jobs.get(id);
    if (!job || job.status !== 'paused') return false;
    job.status = 'queued';
    job.progress = 0;
    emitProgress(job);
    saveJobsNow();
    processQueue();
    return true;
}

export function cancelAll() {
    const ids = Array.from(jobs.keys());
    for (const id of ids) {
        cancelJob(id);
    }
}

// Server shutdown: stop children without destroying the queue. In-flight jobs
// become queued again (yt-dlp --continue resumes them on the next boot) while
// explicit pauses are preserved.
export function shutdownQueue() {
    for (const job of jobs.values()) {
        if (job.status !== 'downloading') continue;
        jobCancelFlags.add(job.id);
        job.status = 'queued';
        terminateProcess(job);
    }
    saveJobsNow();
}

export function onProgress(callback) {
    progressCallbacks.push(callback);
    return () => {
        progressCallbacks = progressCallbacks.filter(cb => cb !== callback);
    };
}

// Fills every free slot: while fewer than maxConcurrency jobs are running,
// start the next queued job.
export function processQueue() {
    while (activeCount < maxConcurrency) {
        const queued = Array.from(jobs.values())
            .find(j => j.status === 'queued' && !activeKeys.has(keyOf(j)));
        if (!queued) break;
        const key = keyOf(queued);
        activeKeys.add(key);
        activeCount++;
        queued.status = 'downloading';
        queued.progress = 0;
        emitProgress(queued);
        executeJob(queued, key)
            .catch((err) => {
                if (jobs.has(queued.id) && queued.status === 'downloading') {
                    queued.status = 'failed';
                    queued.error = String(err?.message || err).slice(0, MAX_ERROR_LENGTH);
                    emitProgress(queued);
                }
            })
            .finally(() => {
                activeCount--;
                activeKeys.delete(key);
                if (!jobs.has(queued.id)) discardUnused(key);
                processQueue();
            });
    }
}

async function executeJob(job, key) {
    try {
        const ytdlpBin = resolveBinary('yt-dlp');
        ensureDir(DOWNLOADS_DIR);

        const jobUrl = normalizeVideoUrl(job.url);
        if (!jobUrl) {
            job.status = 'failed';
            job.error = 'Invalid URL';
            emitProgress(job);
            return;
        }
        job.url = jobUrl;
        job.note = undefined;

        const existing = findExisting(key);
        if (existing) {
            job.status = 'completed';
            job.progress = 100;
            job.filename = existing;
            job.note = 'Already downloaded';
            emitProgress(job);
            saveJobsNow();
            return;
        }

        const makeArgs = (formatSelector) => {
            const args = buildJobArgs(job.options, formatSelector, stagingDir(key));
            args.push('--newline', '--progress', '--no-simulate', '--no-quiet');
            args.push('--progress-template', PROGRESS_TEMPLATE);
            // The planned size describes the video, which captions don't fetch.
            if (!job.options.captionsOnly) args.push('--print', TOTAL_TEMPLATE);
            args.push('--print', 'after_move:filename');
            args.push('--', jobUrl);
            return args;
        };

        const runAttempt = (args, formatSelector = job.options.formatSelector) => new Promise((resolve) => {
            // Clear size/speed from a previous attempt so a fallback run (or a
            // resumed job) does not show stale numbers while yt-dlp re-probes.
            job.totalBytes = undefined;
            job.downloadedBytes = 0;
            job.speed = undefined;
            job.eta = undefined;

            const proc = spawn(ytdlpBin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
            job._process = proc;
            let filename = '';
            let errData = '';

            // Depending on flags, yt-dlp emits "[download] x%" progress lines
            // on stdout (measured empirically with --print + --no-simulate)
            // or stderr — so watch both.
            // A single explicit format (or audio extraction) produces one file;
            // a "+" selector downloads and merges two.
            const singleFormat = typeof formatSelector === 'string' &&
                formatSelector.trim() &&
                !formatSelector.includes('+');
            const { audioOnly, captionsOnly, subFormat } = job.options;
            const expectedFiles = audioOnly || captionsOnly || singleFormat ? 1 : 2;
            job.expectedFiles = expectedFiles;
            job.fileIndex = 1;
            const trackProgress = createProgressTracker(job, expectedFiles);
            const trackStdout = makeLineBuffer((lines) => { if (trackProgress(lines)) emitIfTracked(job); });
            const trackStderr = makeLineBuffer((lines) => { if (trackProgress(lines)) emitIfTracked(job); });

            proc.stdout.on('data', (data) => {
                const text = data.toString();
                trackStdout(text);
                // Keep a rolling tail: the final `--print after_move:filename`
                // line is always the last stdout output, so never let older
                // progress noise push it out of the buffer.
                if (filename.length + text.length > 200000) {
                    filename = filename.slice(-100000);
                }
                filename += text;
            });

            proc.stderr.on('data', (data) => {
                const text = data.toString();
                trackStderr(text);
                if (errData.length < 50000) errData += text;
            });

            proc.on('close', (code) => {
                job._process = null;
                clearKillTimer(job);
                const wasCancelled = jobCancelFlags.has(job.id);
                jobCancelFlags.delete(job.id);

                if (wasCancelled) {
                    emitIfTracked(job);
                    saveJobsNow();
                    resolve({ cancelled: true });
                } else if (code === 0 && captionsOnly && !captionFile(filename, subFormat)) {
                    resolve({ ok: false, error: 'No captions in that language for this video' });
                } else if (code === 0) {
                    try {
                        resolve(complete(job, key, filename));
                    } catch (err) {
                        resolve({ ok: false, error: `Couldn't save the file: ${err.message}` });
                    }
                } else {
                    resolve({
                        ok: false,
                        error: (errData.trim() || `Exit code ${code}`).slice(0, MAX_ERROR_LENGTH),
                    });
                }
            });

            proc.on('error', (err) => {
                job._process = null;
                clearKillTimer(job);
                jobCancelFlags.delete(job.id);
                resolve({ ok: false, error: String(err.message).slice(0, MAX_ERROR_LENGTH) });
            });
        });

        let result = await runAttempt(makeArgs());
        if (result.cancelled || result.ok) return;

        if (!job.options.audioOnly && !job.options.captionsOnly && isFormatError(result.error) && job.status === 'downloading' && !jobCancelFlags.has(job.id)) {
            const fallbackSelector = fallbackFormatSelector(job.options.quality);
            job.progress = 0;
            job.error = '';
            emitIfTracked(job);
            result = await runAttempt(makeArgs(fallbackSelector), fallbackSelector);
            if (result.cancelled || result.ok) return;
        }

        if (jobs.has(job.id) && job.status === 'downloading') {
            job.status = 'failed';
            job.error = result.error;
            emitIfTracked(job);
            saveJobsNow();
        }
    } catch (err) {
        // Never let a setup failure escape: it would become an unhandled
        // rejection and leak the queue slot permanently. Guard against ghost
        // events (job removed mid-setup) and don't clobber a cancelled job's
        // paused status.
        if (jobs.has(job.id) && (job.status === 'downloading' || job.status === 'queued')) {
            job.status = 'failed';
            job.error = String(err?.message || err).slice(0, MAX_ERROR_LENGTH);
            emitIfTracked(job);
            saveJobsNow();
        }
    }
}

// Moves the finished files into the library and marks the job done.
function complete(job, key, stdout) {
    const { captionsOnly, subFormat } = job.options;
    const printed = captionsOnly ? captionFile(stdout, subFormat) : extractFilename(stdout);
    const moved = publish(key);
    // yt-dlp also exits successfully when a filter skips the video entirely.
    if (!moved.size && !printed) {
        return { ok: false, error: 'yt-dlp finished without saving a file. Check the filters in Settings.' };
    }
    job.filename = moved.get(printed) || printed;
    if (moved.size) remember(key, job.filename, Array.from(moved.values()));
    job.status = 'completed';
    job.progress = 100;
    if (job.totalBytes > 0) job.downloadedBytes = job.totalBytes;
    job.speed = undefined;
    job.eta = undefined;
    emitIfTracked(job);
    saveJobsNow();
    return { ok: true };
}

function isFormatError(message) {
    return /requested format is not available|couldn'?t find format|no such format/i.test(String(message || ''));
}

// Restore persisted jobs (if any) and immediately fill the free slots so a
// restart continues queued/interrupted downloads.
loadConcurrency();
loadPersistedJobs();
processQueue();
