import fs from 'fs';
import os from 'os';
import path from 'path';
import { jest } from '@jest/globals';

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ytdlp-defaults-'));
jest.unstable_mockModule('../src/paths.js', () => ({ DATA_DIR, ensureDir: () => {} }));

const { getOutputDefaults, setOutputDefaults, getEffectiveDefaults } = await import('../src/output-defaults.js');

const SAFE = {
  videoFormat: 'mp4',
  audioFormat: 'm4a',
  quality: '1080p',
  applyDefaults: true,
  applyDefaultsHome: true,
  applyDefaultsChannels: true,
};

describe('output defaults', () => {
  beforeEach(() => {
    setOutputDefaults(SAFE);
  });

  afterAll(() => {
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
  });

  it('starts from safe defaults including 1080p', () => {
    expect(getOutputDefaults()).toEqual(SAFE);
  });

  it('persists a changed resolution', () => {
    setOutputDefaults({ quality: '720p' });
    const saved = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'output-defaults.json'), 'utf8'));
    expect(saved.quality).toBe('720p');
  });

  it('rejects an unknown resolution', () => {
    expect(() => setOutputDefaults({ quality: '9000p' })).toThrow(/quality/);
  });

  it('rejects non-boolean toggles', () => {
    expect(() => setOutputDefaults({ applyDefaults: 'yes' })).toThrow(/boolean/);
  });

  it('gates defaults globally and per area', () => {
    setOutputDefaults({ applyDefaults: false });
    expect(getEffectiveDefaults('home')).toBeNull();

    setOutputDefaults({ applyDefaults: true, applyDefaultsHome: false });
    expect(getEffectiveDefaults('home')).toBeNull();
    expect(getEffectiveDefaults('channels')).toEqual({
      videoFormat: 'mp4',
      audioFormat: 'm4a',
      quality: '1080p',
    });
  });
});
