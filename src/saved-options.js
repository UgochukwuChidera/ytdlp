import fs from 'fs';
import path from 'path';
import { DATA_DIR, ensureDir } from './paths.js';
import { YTDLP_OPTIONS } from './ytdlp-options.js';
import { isDangerousFlag } from './ytdlp-args.js';

// Options saved from the Options tab, keyed by raw yt-dlp flag.
// Kept strictly separate from YTDLP_OPTIONS, which is the display catalogue.
const KNOWN_FLAGS = new Set(Object.values(YTDLP_OPTIONS).flat().map(o => o.flag));

// Flags that must never reach the download command line: they change where
// files are written or what yt-dlp prints, which our parsing depends on.
const BLOCKED_FLAGS = new Set(['-o', '-P', '--paths', '-s', '--simulate', '--print', '--dump-json', '--dump-single-json']);

// Flags the lookup and subscription checks need too, to reach the same sites.
const NETWORK_FLAGS = new Set((YTDLP_OPTIONS.network || []).map(o => o.flag));

// Owner-only, because a proxy address can carry a password.
const FILE = path.join(DATA_DIR, 'saved-options.json');

let saved = {};

function persist() {
    try {
        ensureDir(DATA_DIR);
        fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(saved), { mode: 0o600 });
        fs.renameSync(`${FILE}.tmp`, FILE);
    } catch (err) {
        console.error('Failed to save yt-dlp options:', err);
    }
}

function isApplied(flag) {
    return !BLOCKED_FLAGS.has(flag) && !isDangerousFlag(flag);
}

// The catalogue minus flags that would be dropped, so none looks like it works.
export function usableOptions() {
    return Object.fromEntries(Object.entries(YTDLP_OPTIONS)
        .map(([group, options]) => [group, options.filter(o => isApplied(o.flag)).map(o => ({ ...o }))]));
}

function validateValue(def, value) {
    if (def.type === 'boolean') return value === true || value === 'true' ? true : null;
    if (def.type === 'number') {
        const n = Number(value);
        return Number.isFinite(n) ? String(n) : null;
    }
    if (def.type === 'choice') return def.choices?.includes(value) ? String(value) : null;
    const s = String(value);
    return s && s.length <= 500 ? s : null;
}

export function applySavedOptions(options) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
        throw new Error('Invalid options payload');
    }
    // The caller sends the whole form, so this replaces what was saved; merging
    // would leave an unticked flag silently active on every later download.
    saved = {};
    const applied = [];
    for (const [key, rawValue] of Object.entries(options)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
        if (!KNOWN_FLAGS.has(key) || !isApplied(key)) continue;
        const def = Object.values(YTDLP_OPTIONS).flat().find(o => o.flag === key);
        if (!def) continue;
        const value = validateValue(def, rawValue);
        if (value === null) continue;
        saved[key] = value;
        applied.push(key);
    }
    persist();
    return applied;
}

export function resetSavedOptions() {
    saved = {};
    persist();
}

export function getSavedOptions() {
    return { ...saved };
}

// Saved options as raw argv for the download command line.
// Defence-in-depth: even though the catalogue is curated, run every flag
// through isDangerousFlag so a future catalogue entry can't bypass the
// extraArgs blocklist.
export function savedOptionsToArgs(only) {
    const args = [];
    for (const [flag, value] of Object.entries(saved)) {
        if (!isApplied(flag) || (only && !only.has(flag))) continue;
        if (value === true) {
            args.push(flag);
        } else {
            args.push(flag, String(value));
        }
    }
    return args;
}

export function savedNetworkArgs() {
    return savedOptionsToArgs(NETWORK_FLAGS);
}

// Restore through the same validation a request goes through.
try {
    const stored = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    applySavedOptions(stored);
} catch {}
