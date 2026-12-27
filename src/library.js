// Keeps downloads named after the video, and never loses one to a name that is
// already taken. yt-dlp skips a download whose filename exists and still exits
// successfully, so each download is written to a private folder first and moved
// into the library afterwards under a free name.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DOWNLOADS_DIR, DATA_DIR, ensureDir } from './paths.js';
import { buildJobArgs } from './job-command.js';

const INDEX_FILE = path.join(DATA_DIR, 'downloaded.json');
const MAX_INDEX_ENTRIES = 2000;
const MAX_NAME_BYTES = 255;

// The same link with the same yt-dlp arguments is the same download.
export function downloadKey(url, options) {
    const args = buildJobArgs(options, undefined, '');
    return crypto.createHash('sha1').update(JSON.stringify([url, args])).digest('hex');
}

export function stagingDir(key) {
    return path.join(DOWNLOADS_DIR, '.partial', key);
}

export function discard(key) {
    try { fs.rmSync(stagingDir(key), { recursive: true, force: true }); } catch {}
}

// "Title.en.srt" is stem "Title" + ".en.srt", so a suffix lands after the title.
function splitName(name) {
    const match = name.match(/(\.[a-z]{2,3}(-[A-Za-z0-9]+)*\.(srt|vtt|ass|lrc)|\.info\.json|\.[^.]*)$/);
    const tail = match && match.index > 0 ? match[0] : '';
    return [name.slice(0, name.length - tail.length), tail];
}

function numbered(stem, tail, n) {
    const suffix = n > 1 ? ` (${n})` : '';
    const chars = Array.from(stem);
    while (chars.length > 1 && Buffer.byteLength(chars.join('') + suffix + tail) > MAX_NAME_BYTES) chars.pop();
    return chars.join('') + suffix + tail;
}

// Moves everything a finished run wrote into the library. Files that belong
// together keep the same number. Returns a Map of staged name -> final name.
export function publish(key) {
    const dir = stagingDir(key);
    const moved = new Map();
    let names;
    try {
        names = fs.readdirSync(dir);
    } catch {
        return moved;
    }

    const groups = new Map();
    for (const name of names) {
        if (/\.(part|ytdl)$|\.part-Frag\d+$/.test(name)) continue;
        const [stem, tail] = splitName(name);
        if (!groups.has(stem)) groups.set(stem, []);
        groups.get(stem).push({ name, tail });
    }

    for (const [stem, files] of groups) {
        let n = 1;
        while (files.some(f => fs.existsSync(path.join(DOWNLOADS_DIR, numbered(stem, f.tail, n))))) n++;
        for (const { name, tail } of files) {
            const target = numbered(stem, tail, n);
            fs.renameSync(path.join(dir, name), path.join(DOWNLOADS_DIR, target));
            moved.set(name, target);
        }
    }
    discard(key);
    return moved;
}

function readIndex() {
    try {
        const data = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
        return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch {
        return {};
    }
}

function sizeOf(name) {
    try {
        return fs.statSync(path.join(DOWNLOADS_DIR, name)).size;
    } catch {
        return null;
    }
}

export function remember(key, filename, allNames) {
    const index = readIndex();
    delete index[key];
    index[key] = { filename, files: allNames.map(name => [name, sizeOf(name)]) };
    const keys = Object.keys(index);
    for (const old of keys.slice(0, keys.length - MAX_INDEX_ENTRIES)) delete index[old];
    try {
        ensureDir(DATA_DIR);
        fs.writeFileSync(`${INDEX_FILE}.tmp`, JSON.stringify(index));
        fs.renameSync(`${INDEX_FILE}.tmp`, INDEX_FILE);
    } catch (err) {
        console.error('Failed to record the download:', err);
    }
}

// The filename of an earlier identical download, if all of it is still there.
export function findExisting(key) {
    const entry = readIndex()[key];
    if (!entry || !Array.isArray(entry.files) || !entry.files.length) return null;
    const intact = entry.files.every(([name, size]) => size !== null && sizeOf(name) === size);
    return intact ? entry.filename : null;
}
