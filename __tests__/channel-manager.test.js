import { jest } from '@jest/globals';
import fs from 'fs';
import os from 'os';
import path from 'path';

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ytdlp-channels-'));
const DATA_FILE = path.join(DATA_DIR, 'channels.json');
const mockDumpJson = jest.fn();

jest.unstable_mockModule('../src/paths.js', () => ({
    DATA_DIR,
    BIN_DIR: path.join(DATA_DIR, 'bin'),
    DOWNLOADS_DIR: path.join(DATA_DIR, 'downloads'),
    ensureDir: (dir) => fs.mkdirSync(dir, { recursive: true }),
}));

jest.unstable_mockModule('../src/ytdlp-runner.js', () => ({ dumpJson: mockDumpJson }));

const manager = await import('../src/channel-manager.js');

const flush = async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
    await new Promise(resolve => setImmediate(resolve));
};

beforeEach(async () => {
    for (const channel of manager.getSubscriptions()) manager.unsubscribe(channel.id);
    fs.rmSync(DATA_FILE, { force: true });
    mockDumpJson.mockReset();
    mockDumpJson.mockResolvedValue({
        channel: 'Fetched Channel',
        thumbnails: [{ id: 'avatar', url: 'https://img.test/avatar.jpg' }],
        subscriber_count: 1200,
        playlist_count: 42,
    });
});

afterAll(() => {
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
});

describe('channel-manager', () => {
    it('subscribes immediately and fills details from metadata in the background', async () => {
        let resolveDump;
        mockDumpJson.mockImplementation(() => new Promise((resolve) => { resolveDump = resolve; }));

        const channel = await manager.subscribe('https://www.youtube.com/@TestChannel/videos');

        expect(channel).toMatchObject({
            url: 'https://www.youtube.com/@TestChannel',
            name: 'TestChannel',
        });
        expect(['pending', 'loading']).toContain(channel.metadataStatus);
        expect(mockDumpJson).toHaveBeenCalledWith('https://www.youtube.com/@TestChannel', [
            '--flat-playlist', '--lazy-playlist', '--playlist-end', '1',
        ]);

        resolveDump({ channel: 'Real Name', thumbnails: [{ id: 'avatar', url: 'https://img.test/real.jpg' }] });
        await flush();

        expect(manager.getChannel(channel.id)).toMatchObject({
            name: 'Real Name',
            avatar: 'https://img.test/real.jpg',
            subscriberCount: 0,
            videoCount: 0,
            metadataStatus: 'ready',
        });
    });

    it('deduplicates normalized channel URLs', async () => {
        await manager.subscribe('https://youtube.com/@same/videos');
        await manager.subscribe('https://youtube.com/@same');
        await flush();

        expect(manager.getSubscriptions()).toHaveLength(1);
    });

    it('does not overwrite a manually edited name', async () => {
        const channel = await manager.subscribe('https://youtube.com/@editme');
        await flush();

        manager.updateChannel(channel.id, { name: 'My Channel', avatar: 'https://img.test/mine.jpg' });
        await manager.refreshChannelMetadata(channel.id);

        expect(manager.getChannel(channel.id)).toMatchObject({
            name: 'My Channel',
            avatar: 'https://img.test/mine.jpg',
        });
    });

    it('scrapes a bounded page of each requested type concurrently', async () => {
        const channel = await manager.subscribe('https://youtube.com/@page');
        await flush();
        mockDumpJson.mockClear();

        mockDumpJson.mockImplementation((url, flags) => new Promise((resolve) => {
            const isVideos = url.endsWith('/videos');
            resolve({
                entries: isVideos
                    ? [
                        { id: 'a', url: 'https://youtube.com/watch?v=a', title: 'A' },
                        { id: 'b', url: 'https://youtube.com/watch?v=b', title: 'B' },
                        { id: 'c', url: 'https://youtube.com/watch?v=c', title: 'C' },
                    ]
                    : [
                        { id: 'b', url: 'https://youtube.com/watch?v=b', title: 'B' },
                        { id: 'd', url: 'https://youtube.com/shorts/d', title: 'D', thumbnail: 'https://img.test/d.jpg' },
                        { id: 'e', url: 'https://youtube.com/shorts/e', title: 'E' },
                    ],
            });
            expect(flags).toContain('--playlist-start');
            expect(flags).toContain('31');
            expect(flags).toContain('--playlist-end');
            expect(flags).toContain('33');
        }));

        const page = await manager.scrapeChannelVideos(channel.id, { types: ['videos', 'shorts'], offset: 30, limit: 2 });

        expect(mockDumpJson).toHaveBeenCalledTimes(2);
        expect(page.results.map(video => video.id)).toEqual(['a', 'b', 'd']);
        expect(page.results[2]).toMatchObject({ type: 'short', thumbnail: 'https://img.test/d.jpg' });
        expect(page.hasMore).toBe(true);
        expect(page.nextOffset).toBe(32);
    });

    it('notifies listeners when subscriptions change', async () => {
        const updates = [];
        const unsubscribe = manager.onChannels(channels => updates.push(channels));

        await manager.subscribe('https://youtube.com/@events');
        unsubscribe();

        expect(updates.length).toBeGreaterThan(0);
        expect(updates.some(channels => channels[0]?.name === 'events')).toBe(true);
    });
});
