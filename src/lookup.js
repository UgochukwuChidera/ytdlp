// Shapes the output of one `yt-dlp --flat-playlist --dump-single-json` run into
// what the Download screen needs: either a single video with its formats, or a
// list of entries. One run answers both, so nothing is fetched twice.

const thumbnailOf = (info) => {
    if (typeof info.thumbnail === 'string') return info.thumbnail;
    const list = Array.isArray(info.thumbnails) ? info.thumbnails : [];
    return list.at(-1)?.url || null;
};

const summary = (info) => ({
    id: info.id ?? null,
    url: info.webpage_url || info.url || null,
    title: info.title || info.id || 'Untitled',
    uploader: info.uploader || info.channel || null,
    duration: Number.isFinite(info.duration) ? info.duration : null,
    thumbnail: thumbnailOf(info),
});

const format = (f) => ({
    id: String(f.format_id),
    ext: f.ext || null,
    width: f.width || null,
    height: f.height || null,
    fps: f.fps || null,
    vcodec: f.vcodec || null,
    acodec: f.acodec || null,
    tbr: f.tbr || null,
    abr: f.abr || null,
    size: f.filesize || null,
    approxSize: f.filesize_approx || null,
    note: f.format_note || null,
});

// Uploaded captions first, then YouTube's automatic ones.
const captionTracks = (tracks, auto) => Object.entries(tracks || {})
    .filter(([lang]) => lang !== 'live_chat')
    .map(([lang, files]) => ({ lang, name: files?.find?.((f) => f.name)?.name || lang, auto }));

// A channel's front page yields playlists of videos (Videos, Shorts, ...), so
// flatten nested entries and drop anything without a URL to download.
function flatten(entries, out = [], seen = new Set()) {
    for (const entry of entries) {
        if (!entry) continue;
        if (Array.isArray(entry.entries)) {
            flatten(entry.entries, out, seen);
            continue;
        }
        const item = summary(entry);
        if (!item.url || seen.has(item.url)) continue;
        seen.add(item.url);
        out.push(item);
    }
    return out;
}

export function shapeLookup(data) {
    if (data && Array.isArray(data.entries)) {
        return {
            kind: 'playlist',
            title: data.title || 'Playlist',
            uploader: data.uploader || data.channel || null,
            entries: flatten(data.entries),
        };
    }
    const info = data || {};
    return {
        kind: 'video',
        video: {
            ...summary(info),
            uploadDate: info.upload_date || null,
            viewCount: Number.isFinite(info.view_count) ? info.view_count : null,
        },
        captions: [...captionTracks(info.subtitles, false), ...captionTracks(info.automatic_captions, true)],
        formats: (Array.isArray(info.formats) ? info.formats : [])
            // Storyboards are preview images, not something to download.
            .filter((f) => f && f.format_id != null && f.ext !== 'mhtml')
            .map(format),
    };
}
