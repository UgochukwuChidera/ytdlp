import { presetRows, closestQuality } from '../frontend/src/lib/presets.js';

const video = (height, ext, size) => ({ height, ext, size, vcodec: ext === 'mp4' ? 'avc1' : 'vp9', acodec: 'none' });
const audio = (ext, size) => ({ ext, size, vcodec: 'none', acodec: ext === 'm4a' ? 'mp4a' : 'opus' });
const formats = [video(2160, 'webm', 900), video(1080, 'mp4', 300), video(720, 'mp4', 150), audio('m4a', 10), audio('webm', 12)];

describe('quality presets', () => {
    it('does not ask for MP4 above the tallest MP4 on offer', () => {
        const top = presetRows(formats, 60, 'mp4').rows[0];
        expect(top.quality).toBe('2160p');
        expect(top.format).toBe('auto');
    });

    it('keeps MP4 where it exists and adds the audio to the size', () => {
        const row = presetRows(formats, 60, 'mp4').rows.find((r) => r.quality === '1080p');
        expect(row.format).toBe('mp4');
        expect(row.size).toBe(310);
    });

    it('highlights the next quality down when the wanted one is missing', () => {
        const { rows } = presetRows(formats, 60, 'mp4');
        expect(closestQuality(rows, '1440p')).toBe('1080p');
        expect(closestQuality(rows, '360p')).toBe('720p');
    });
});
