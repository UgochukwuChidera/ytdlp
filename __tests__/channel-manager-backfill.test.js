import { jest } from '@jest/globals';
import fs from 'fs';
import os from 'os';
import path from 'path';

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ytdlp-channels-backfill-'));
const DATA_FILE = path.join(DATA_DIR, 'channels.json');
const mockDumpJson = jest.fn();

fs.writeFileSync(DATA_FILE, JSON.stringify([
    {
        id: 'old-channel',
        url: 'https://www.youtube.com/@OldChannel',
        name: 'https://www.youtube.com/@OldChannel',
        subscriberCount: 0,
        videoCount: 0,
        createdAt: 1,
    },
]));

jest.unstable_mockModule('../src/paths.js', () => ({
    DATA_DIR,
    BIN_DIR: path.join(DATA_DIR, 'bin'),
    DOWNLOADS_DIR: path.join(DATA_DIR, 'downloads'),
    ensureDir: (dir) => fs.mkdirSync(dir, { recursive: true }),
}));

jest.unstable_mockModule('../src/ytdlp-runner.js', () => ({ dumpJson: mockDumpJson }));

mockDumpJson.mockResolvedValue({
    channel: 'Old Channel',
    channel_id: 'UC-old',
    thumbnails: [{ id: 'avatar_uncropped', url: 'https://img.test/old-avatar.jpg' }],
    subscriber_count: 99,
    playlist_count: 7,
});

const manager = await import('../src/channel-manager.js');

const waitFor = async (predicate) => {
    for (let i = 0; i < 100; i++) {
        if (predicate()) return;
        await new Promise(resolve => setTimeout(resolve, 10));
    }
};

afterAll(() => {
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
});

describe('channel backfill', () => {
    it('migrates URL names immediately and refreshes old channels in the background', async () => {
        expect(manager.getChannel('old-channel').name).not.toMatch(/^https?:\/\//);

        await waitFor(() => manager.getChannel('old-channel').metadataStatus === 'ready');

        expect(mockDumpJson).toHaveBeenCalledWith('https://www.youtube.com/@OldChannel', [
            '--flat-playlist', '--lazy-playlist', '--playlist-end', '1',
        ]);
        expect(manager.getChannel('old-channel')).toMatchObject({
            name: 'Old Channel',
            avatar: 'https://img.test/old-avatar.jpg',
            subscriberCount: 99,
            videoCount: 7,
            externalId: 'UC-old',
            metadataStatus: 'ready',
        });
    });
});
