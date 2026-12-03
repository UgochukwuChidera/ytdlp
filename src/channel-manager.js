import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { dumpJson } from './ytdlp-runner.js';
import { DATA_DIR, ensureDir } from './paths.js';

const DATA_FILE = path.join(DATA_DIR, 'channels.json');
const SCRAPE_TYPES = ['videos', 'shorts', 'streams'];
const DEFAULT_PAGE_SIZE = 30;
const MAX_PAGE_SIZE = 100;
const MAX_NAME_LENGTH = 200;
const MAX_URL_LENGTH = 2000;
const METADATA_STATUSES = new Set(['pending', 'loading', 'ready', 'failed']);

let subscriptions = [];
let listeners = new Set();
const refreshing = new Map();
let backfillRunning = false;

function isUrlLike(value) {
    return /^https?:\/\//i.test(String(value || '').trim());
}

function normalizeUrl(raw) {
    let value = String(raw).trim();
    if (value && !/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
        value = `https://${value}`;
    }
    try {
        const parsed = new URL(value);
        parsed.hash = '';
        parsed.search = '';
        let pathname = parsed.pathname.replace(/\/+$/, '');
        pathname = pathname.replace(/\/(?:videos|shorts|streams|featured)$/i, '');
        pathname = pathname.replace(/\/+$/, '');
        return `${parsed.protocol}//${parsed.host}${pathname}`;
    } catch {
        return String(raw).trim().replace(/\/+$/, '').replace(/\/(?:videos|shorts|streams|featured)$/i, '');
    }
}

function cleanSegment(value) {
    let decoded = value;
    try { decoded = decodeURIComponent(value); } catch {}
    return decoded.replace(/[-_]+/g, ' ').trim();
}

function nameFromUrl(raw) {
    try {
        const parsed = new URL(normalizeUrl(raw));
        const parts = parsed.pathname.split('/').filter(Boolean);
        const handle = parts.find(p => p.startsWith('@'));
        if (handle) return cleanSegment(handle.slice(1)) || 'Channel';
        const kindIndex = parts.findIndex(p => /^(channel|c|user)$/i.test(p));
        if (kindIndex >= 0 && parts[kindIndex + 1]) {
            return `Channel ${parts[kindIndex + 1].slice(0, 12)}`;
        }
        const last = parts[parts.length - 1];
        if (last) return cleanSegment(last) || 'Channel';
        return parsed.hostname.replace(/^www\./, '');
    } catch {
        return 'New channel';
    }
}

function sanitizeAvatar(value) {
    const avatar = String(value || '').trim();
    if (!avatar) return undefined;
    try {
        const parsed = new URL(avatar);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
        return avatar.slice(0, MAX_URL_LENGTH);
    } catch {
        return undefined;
    }
}

function pickAvatar(info) {
    const thumbnails = Array.isArray(info.thumbnails) ? info.thumbnails : [];
    const avatar = thumbnails.find(t => /avatar/i.test(`${t.id || ''} ${t.name || ''}`))
        || thumbnails[thumbnails.length - 1]
        || info.thumbnail;
    if (typeof avatar === 'string') return sanitizeAvatar(avatar);
    return sanitizeAvatar(avatar?.url);
}

function clampInt(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, Math.floor(num)));
}

function emit() {
    const snapshot = getSubscriptions();
    for (const callback of listeners) {
        try { callback(snapshot); } catch {}
    }
}

function load() {
    ensureDir(DATA_DIR);
    try {
        if (!fs.existsSync(DATA_FILE)) {
            subscriptions = [];
            return;
        }
        const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
        subscriptions = Array.isArray(raw)
            ? raw
                .filter(item => item && typeof item === 'object' && typeof item.id === 'string' && typeof item.url === 'string')
                .map(item => {
                    const storedName = typeof item.name === 'string' ? item.name.trim() : '';
                    return {
                        id: item.id,
                        url: item.url,
                        name: storedName && !isUrlLike(storedName) ? storedName.slice(0, MAX_NAME_LENGTH) : nameFromUrl(item.url),
                        avatar: sanitizeAvatar(item.avatar),
                        subscriberCount: Number.isFinite(item.subscriberCount) ? item.subscriberCount : 0,
                        videoCount: Number.isFinite(item.videoCount) ? item.videoCount : 0,
                        metadataStatus: METADATA_STATUSES.has(item.metadataStatus) ? item.metadataStatus : 'ready',
                        nameLocked: item.nameLocked === true,
                        avatarLocked: item.avatarLocked === true,
                        externalId: typeof item.externalId === 'string' ? item.externalId : undefined,
                        lastChecked: typeof item.lastChecked === 'string' ? item.lastChecked : undefined,
                        createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
                    };
                })
            : [];
    } catch (err) {
        console.error('[channels] failed to load subscriptions:', err?.message || err);
        subscriptions = [];
        try { fs.renameSync(DATA_FILE, `${DATA_FILE}.corrupt-${Date.now()}`); } catch {}
    }
}

function save() {
    ensureDir(DATA_DIR);
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(subscriptions, null, 2), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
    emit();
}

function needsBackfill(channel) {
    const lastChecked = Date.parse(channel.lastChecked || '');
    if (Number.isFinite(lastChecked) && Date.now() - lastChecked < 24 * 60 * 60 * 1000) return false;
    return !channel.avatar || !channel.name || isUrlLike(channel.name) || channel.metadataStatus === 'pending';
}

function scheduleBackfill() {
    if (backfillRunning) return;
    const ids = subscriptions.filter(needsBackfill).map(channel => channel.id);
    if (ids.length === 0) return;

    backfillRunning = true;
    Promise.resolve().then(async () => {
        for (const id of ids) {
            if (!subscriptions.some(channel => channel.id === id)) continue;
            await refreshChannelMetadata(id).catch(() => {});
        }
    }).finally(() => {
        backfillRunning = false;
    });
}

load();
scheduleBackfill();

function generateId() {
    return crypto.randomUUID();
}

async function performRefresh(id) {
    const channel = subscriptions.find(s => s.id === id);
    if (!channel) return null;

    channel.metadataStatus = 'loading';
    emit();
    try {
        const info = await dumpJson(channel.url, ['--flat-playlist', '--lazy-playlist', '--playlist-end', '1']);
        if (!channel.nameLocked) {
            channel.name = info.channel || info.uploader || info.title || channel.name;
        }
        if (!channel.avatarLocked) channel.avatar = pickAvatar(info) || channel.avatar;
        channel.externalId = info.channel_id || info.id || channel.externalId;
        if (Number.isFinite(info.subscriber_count)) channel.subscriberCount = info.subscriber_count;
        if (Number.isFinite(info.playlist_count)) channel.videoCount = info.playlist_count;
        channel.metadataStatus = 'ready';
    } catch (err) {
        console.error(`[channels] metadata refresh failed for ${channel.url}:`, err?.message || err);
        channel.metadataStatus = 'failed';
    }
    channel.lastChecked = new Date().toISOString();
    save();
    return channel;
}

export function refreshChannelMetadata(id) {
    if (refreshing.has(id)) return refreshing.get(id);
    const promise = performRefresh(id).finally(() => refreshing.delete(id));
    refreshing.set(id, promise);
    return promise;
}

export async function subscribe(rawUrl) {
    const url = normalizeUrl(rawUrl);
    const existing = subscriptions.find(s => normalizeUrl(s.url) === url);
    if (existing) {
        if (existing.metadataStatus === 'pending' || existing.metadataStatus === 'failed') {
            void refreshChannelMetadata(existing.id);
        }
        return existing;
    }

    const channel = {
        id: generateId(),
        url,
        name: nameFromUrl(url),
        avatar: undefined,
        subscriberCount: 0,
        videoCount: 0,
        metadataStatus: 'pending',
        nameLocked: false,
        avatarLocked: false,
        externalId: undefined,
        lastChecked: undefined,
        createdAt: Date.now(),
    };

    subscriptions.push(channel);
    save();
    void Promise.resolve().then(() => refreshChannelMetadata(channel.id));
    return channel;
}

export function unsubscribe(id) {
    const idx = subscriptions.findIndex(s => s.id === id);
    if (idx === -1) return false;
    subscriptions.splice(idx, 1);
    save();
    return true;
}

export function getSubscriptions() {
    return subscriptions.map(channel => ({ ...channel }));
}

export function getChannel(id) {
    const channel = subscriptions.find(s => s.id === id);
    return channel ? { ...channel } : null;
}

export function onChannels(callback) {
    if (typeof callback !== 'function') return () => {};
    listeners.add(callback);
    return () => listeners.delete(callback);
}

export function updateChannel(id, data = {}) {
    const channel = subscriptions.find(s => s.id === id);
    if (!channel) return null;

    let changed = false;
    if (typeof data.name === 'string' && data.name.trim()) {
        channel.name = data.name.trim().slice(0, MAX_NAME_LENGTH);
        channel.nameLocked = true;
        channel.metadataStatus = 'ready';
        changed = true;
    }
    if (typeof data.avatar === 'string') {
        channel.avatar = sanitizeAvatar(data.avatar);
        channel.avatarLocked = true;
        changed = true;
    }
    if (changed) save();
    return { ...channel };
}

export async function scrapeChannelVideos(id, options = {}) {
    const channel = subscriptions.find(s => s.id === id);
    if (!channel) throw new Error('Channel not found');

    const opts = Array.isArray(options) ? { types: options } : (options && typeof options === 'object' ? options : {});
    const requested = Array.isArray(opts.types) && opts.types.length ? opts.types : null;
    const typesToScrape = requested
        ? SCRAPE_TYPES.filter(t => requested.includes(t) || requested.includes('all'))
        : SCRAPE_TYPES;
    const offset = clampInt(opts.offset, 0, 10000, 0);
    const limit = clampInt(opts.limit, 1, MAX_PAGE_SIZE, DEFAULT_PAGE_SIZE);
    const start = offset + 1;
    const end = offset + limit + 1;

    const pages = await Promise.all(typesToScrape.map(async (type) => {
        const url = `${normalizeUrl(channel.url)}/${type}`;
        try {
            const data = await dumpJson(url, [
                '--flat-playlist',
                '--lazy-playlist',
                '--ignore-errors',
                '--playlist-start', String(start),
                '--playlist-end', String(end),
            ]);
            const entries = Array.isArray(data.entries) ? data.entries : [];
            const videos = entries.slice(0, limit).map(entry => ({
                id: entry.id,
                url: entry.url || entry.webpage_url,
                title: entry.title || entry.id || 'Untitled',
                duration: entry.duration,
                uploaded: entry.upload_date,
                viewCount: entry.view_count,
                thumbnail: typeof entry.thumbnail === 'string'
                    ? entry.thumbnail
                    : (entry.thumbnails?.[0]?.url || undefined),
                type: type === 'shorts' ? 'short' : type === 'streams' ? 'stream' : 'video',
            })).filter(video => video.url);
            return { videos, hasMore: entries.length > limit, error: null };
        } catch (err) {
            return { videos: [], hasMore: false, error: err?.message || String(err) };
        }
    }));

    const seen = new Set();
    const results = [];
    for (const video of pages.flatMap(page => page.videos)) {
        const key = video.id || video.url;
        if (seen.has(key)) continue;
        seen.add(key);
        results.push(video);
    }

    return {
        results,
        hasMore: pages.some(page => page.hasMore),
        nextOffset: offset + limit,
        errors: pages.filter(page => page.error).map(() => 'Could not load one section'),
    };
}
