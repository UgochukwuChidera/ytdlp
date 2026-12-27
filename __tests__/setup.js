// Tests that save settings must not touch the real app data directory.
import fs from 'fs';
import os from 'os';
import path from 'path';

process.env.YTDLP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ytdlp-test-data-'));
