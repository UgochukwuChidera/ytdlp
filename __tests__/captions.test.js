import { buildQualityArgs, captionFile, sanitizeSubLangs } from '../src/ytdlp-args.js';
import { shapeLookup } from '../src/lookup.js';

const dirs = { binDir: '/bin', downloadsDir: '/dl' };

describe('captions mode', () => {
    it('writes subtitles without downloading the video', () => {
        const args = buildQualityArgs({ captionsOnly: true, subLangs: 'fr', subFormat: 'vtt', quality: '1080p' }, dirs);
        expect(args).toEqual(expect.arrayContaining(['--skip-download', '--write-subs', '--sub-langs', 'fr', '--convert-subs', 'vtt']));
        expect(args).not.toContain('-f');
        expect(args).not.toContain('--write-auto-subs');
    });

    it('adds auto-generated captions only when asked', () => {
        expect(buildQualityArgs({ captionsOnly: true, autoSubs: true }, dirs)).toContain('--write-auto-subs');
    });

    it('refuses anything that is not a language list', () => {
        expect(sanitizeSubLangs('en, fr')).toBe('en,fr');
        expect(sanitizeSubLangs('en.*')).toBe('en.*');
        expect(sanitizeSubLangs('--exec')).toBeNull();
        expect(sanitizeSubLangs('en;ls')).toBeNull();
    });

    it('names the converted file, and reports when nothing was written', () => {
        expect(captionFile('[info] Writing video subtitles to: /dl/A.en.vtt\n', 'srt')).toBe('A.en.srt');
        expect(captionFile('[info] There are no subtitles for the requested languages\n', 'srt')).toBeNull();
    });

    it('lists uploaded tracks before automatic ones', () => {
        const { captions } = shapeLookup({ subtitles: { en: [{ name: 'English' }], live_chat: [] }, automatic_captions: { fr: [] } });
        expect(captions).toEqual([{ lang: 'en', name: 'English', auto: false }, { lang: 'fr', name: 'fr', auto: true }]);
    });
});
