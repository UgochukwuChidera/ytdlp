import { previewCommand, resolveJobOptions, buildJobArgs, shellQuote } from '../src/job-command.js';
import { applySavedOptions, resetSavedOptions, getSavedOptions } from '../src/saved-options.js';
import { shapeLookup } from '../src/lookup.js';

afterEach(() => resetSavedOptions());

describe('command preview', () => {
    const url = 'https://example.com/watch?v=abc';

    it('contains exactly the arguments the queue would run', () => {
        const request = { quality: '720p', format: 'mkv' };
        const { command } = previewCommand(url, request);
        for (const arg of buildJobArgs(resolveJobOptions(request))) {
            expect(command).toContain(shellQuote(arg));
        }
        expect(command.endsWith(`-- ${shellQuote(url)}`)).toBe(true);
    });

    it('hides plumbing flags on screen but keeps them in the copied command', () => {
        const { command, display } = previewCommand(url, { quality: '1080p' });
        expect(command).toContain('--ffmpeg-location');
        expect(display).not.toContain('--ffmpeg-location');
        expect(display.startsWith('yt-dlp ')).toBe(true);
    });

    it('reflects saved yt-dlp options', () => {
        applySavedOptions({ '--no-overwrites': true });
        expect(previewCommand(url).display).toContain('--no-overwrites');
    });

    it('quotes shell metacharacters', () => {
        expect(shellQuote("a'b; rm -rf /", 'linux')).toBe(`'a'\\''b; rm -rf /'`);
    });
});

describe('saved options', () => {
    it('drops a flag that is no longer in the submitted form', () => {
        applySavedOptions({ '--no-overwrites': true, '--ignore-errors': true });
        applySavedOptions({ '--ignore-errors': true });
        expect(getSavedOptions()).toEqual({ '--ignore-errors': true });
    });
});

describe('shapeLookup', () => {
    it('describes a single video and leaves out storyboards', () => {
        const result = shapeLookup({
            id: 'a', title: 'A', webpage_url: 'https://example.com/a',
            formats: [
                { format_id: 'sb0', ext: 'mhtml' },
                { format_id: 137, ext: 'mp4', height: 1080, vcodec: 'avc1', acodec: 'none', filesize: 10 },
            ],
        });
        expect(result.kind).toBe('video');
        expect(result.formats).toEqual([expect.objectContaining({ id: '137', height: 1080, size: 10 })]);
    });

    it('flattens nested playlists and removes duplicates', () => {
        const result = shapeLookup({
            title: 'Channel',
            entries: [
                { title: 'Videos', entries: [{ id: '1', url: 'https://example.com/1' }] },
                { id: '1', url: 'https://example.com/1' },
                { id: '2', url: 'https://example.com/2', thumbnails: [{ url: 't.jpg' }] },
                { id: 'no-url' },
                null,
            ],
        });
        expect(result.kind).toBe('playlist');
        expect(result.entries.map(e => e.id)).toEqual(['1', '2']);
        expect(result.entries[1].thumbnail).toBe('t.jpg');
    });
});
