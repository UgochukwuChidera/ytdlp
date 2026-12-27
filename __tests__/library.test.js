import fs from 'fs';
import os from 'os';
import path from 'path';
import { jest } from '@jest/globals';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ytdlp-library-'));
const DOWNLOADS_DIR = path.join(root, 'downloads');
const DATA_DIR = path.join(root, 'data');

jest.unstable_mockModule('../src/paths.js', () => ({
    DOWNLOADS_DIR,
    DATA_DIR,
    BIN_DIR: path.join(root, 'bin'),
    getBinDir: () => path.join(root, 'bin'),
    ensureDir: (dir) => fs.mkdirSync(dir, { recursive: true }),
}));

const { downloadKey, stagingDir, publish, remember, findExisting } = await import('../src/library.js');

function stage(key, files) {
    fs.mkdirSync(stagingDir(key), { recursive: true });
    for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(stagingDir(key), name), body);
}
const saved = (name) => fs.readFileSync(path.join(DOWNLOADS_DIR, name), 'utf8');

beforeEach(() => fs.rmSync(DOWNLOADS_DIR, { recursive: true, force: true }));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe('publish', () => {
    it('keeps the video title when the name is free', () => {
        stage('a', { 'My Video.mp4': 'one' });
        expect(publish('a').get('My Video.mp4')).toBe('My Video.mp4');
        expect(fs.existsSync(stagingDir('a'))).toBe(false);
    });

    it('numbers a taken name instead of skipping or overwriting', () => {
        for (const [key, body] of [['a', 'one'], ['b', 'two'], ['c', 'three']]) {
            stage(key, { 'My Video.mp4': body });
            publish(key);
        }
        expect(['My Video.mp4', 'My Video (2).mp4', 'My Video (3).mp4'].map(saved)).toEqual(['one', 'two', 'three']);
    });

    it('gives a video and its subtitles the same number', () => {
        stage('a', { 'Talk.mp4': 'old' });
        publish('a');
        stage('b', { 'Talk.mp4': 'new', 'Talk.en.srt': 'subs' });
        publish('b');
        expect(saved('Talk (2).en.srt')).toBe('subs');
        expect(saved('Talk (2).mp4')).toBe('new');
    });

    it('leaves unfinished pieces behind', () => {
        stage('a', { 'Talk.mp4': 'x', 'Talk.f137.mp4.part': 'y', 'Talk.mp4.ytdl': 'z' });
        expect([...publish('a').keys()]).toEqual(['Talk.mp4']);
    });

    it('stays within the filename length limit', () => {
        const long = `${'é'.repeat(125)}.mp4`;
        stage('a', { [long]: 'x' });
        publish('a');
        stage('b', { [long]: 'y' });
        const [name] = [...publish('b').values()];
        expect(Buffer.byteLength(name)).toBeLessThanOrEqual(255);
        expect(name.endsWith(' (2).mp4')).toBe(true);
    });
});

describe('earlier downloads', () => {
    it('are recognised only while the file is still there', () => {
        stage('a', { 'Talk.mp4': 'x' });
        publish('a');
        remember('a', 'Talk.mp4', ['Talk.mp4']);
        expect(findExisting('a')).toBe('Talk.mp4');
        fs.rmSync(path.join(DOWNLOADS_DIR, 'Talk.mp4'));
        expect(findExisting('a')).toBeNull();
    });

    it('are told apart by quality', () => {
        const url = 'https://example.com/v';
        expect(downloadKey(url, { quality: '720p' })).not.toBe(downloadKey(url, { quality: '1080p' }));
        expect(downloadKey(url, { quality: '720p' })).toBe(downloadKey(url, { quality: '720p' }));
    });
});
