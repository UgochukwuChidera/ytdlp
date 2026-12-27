# yt-dlp app

A local web interface for [yt-dlp](https://github.com/yt-dlp/yt-dlp). Paste a link, pick a row, and see the exact command before it runs.

Everything runs on your machine: no accounts, no cloud.

![The Download screen: a format table, the yt-dlp command it will run, and the queue on the right](docs/screenshots/download.png)

## What it does

- **One lookup.** Paste a video, playlist or channel link; the app works out which it is.
- **Readable formats.** One row per resolution with estimated size, and the full yt-dlp format list one click away.
- **Captions on their own.** Save subtitles as `.srt` or `.vtt` without downloading the video, for one video or a whole playlist.
- **No hidden flags.** The command preview is built by the same code that runs the download. Copy it into a terminal if you prefer.
- **A queue on every screen.** 1–10 parallel downloads with live progress, pause, resume and retry. It survives restarts.
- **Library.** Search, open, save a copy, delete.
- **Subscriptions.** Keep channels, browse their videos, download a selection.
- **Settings.** Install and update yt-dlp and ffmpeg, set defaults, and toggle yt-dlp options.

| Playlist | Library |
| --- | --- |
| ![Selecting videos from a playlist](docs/screenshots/playlist.png) | ![Finished files with open, save and delete](docs/screenshots/library.png) |

| Dark theme | Phone width |
| --- | --- |
| <img src="docs/screenshots/dark.png" alt="The Download screen in the dark theme" width="640"> | <img src="docs/screenshots/phone.png" alt="The Download screen on a narrow screen" width="200"> |

<sub>Screenshots use made-up sample data.</sub>

## Quick start

You need **Node.js 20+**. On Linux, `xdg-utils` or `glib2` enables the "Open file" and "Open folder" buttons.

```bash
git clone https://github.com/UgochukwuChidera/ytdlp.git
cd ytdlp
npm run setup   # install dependencies and build the interface
npm start       # http://localhost:4444
```

On first launch, open **Settings** and click **Download all** to fetch `yt-dlp` and `ffmpeg`.

## Run it as a background service (optional)

Starts at login, restarts if it crashes, capped at 512 MB RAM. Idle, it uses roughly 40–60 MB and ~0% CPU; yt-dlp/ffmpeg only run during actual downloads.

```bash
npm run service:install    # Linux: systemd user unit / macOS: launchd agent / Windows: printed instructions
npm run service:status
npm run service:uninstall
```

Linux logs: `journalctl --user -u ytdlp-app -f`

## Local hostname alias (optional)

Make `http://ytdlp.local` resolve to this machine:

```bash
npm run alias:install    # adds a marked block to /etc/hosts (prompts for sudo)
npm run alias:check
npm run alias:remove     # clean removal
```

The alias only affects this machine — browsers on other devices still need `http://<your-ip>:4444`, which is not exposed by default.

## HTTPS (optional)

Get a padlock on `https://ytdlp.local` via a private local CA:

```bash
npm run tls:install    # generates CA + server cert (no sudo needed)
npm run tls:nss        # imports the CA into Firefox/Chrome — close browsers first
```

`tls:install` also prints the one sudo command to trust the CA system-wide
(makes plain `curl` work too). The server detects the certs on restart and
serves `https://…:443`; `http://ytdlp.local` then redirects there. Remove with
`npm run tls:remove`.

## Updating

```bash
git pull
npm run setup
systemctl --user restart ytdlp-app   # only if you installed the Linux service
```

The restart matters: `setup` rebuilds the page, but a server that is already running keeps the old code. If you use `npm start` instead, stop it and start it again.

## Where things live

| What | Where |
| --- | --- |
| Downloads | `~/Downloads/ytdlp-app` (override with `YTDLP_DOWNLOADS_DIR`) |
| Binaries, queue, subscriptions, download defaults | `~/.local/share/ytdlp-app` on Linux, `~/Library/Application Support/ytdlp-app` on macOS |

Files are named after the video's title. If that name is already taken by something else, the new file gets ` (2)`, ` (3)` and so on. Asking for the same download again while the file is still there does nothing and says "Already downloaded". Unfinished downloads wait in a hidden `.partial` folder.

The proxy and other network options are also used for lookups and subscription checks.

## Configuration (env vars)

| Var | Default | Purpose |
|---|---|---|
| `PORT` | `4444` | HTTP port (manual `npm start`) |
| `PORTS` | `PORT` | Comma-separated ports the service listens on (Linux service: `80,4444`) |
| `HOST` | `127.0.0.1` | Bind address (loopback only — there is no auth) |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1,::1,ytdlp.local` | Host-header allowlist (DNS-rebinding guard) |
| `TLS` | enabled if certs exist | Set `0` to disable the 443 listener |
| `TLS_DIR` | `<data dir>/tls` | Where the CA + server cert live |
| `YTDLP_DOWNLOADS_DIR` | `~/Downloads/ytdlp-app` | Download destination |
| `CORS_ORIGIN` | disabled | Cross-origin API access (leave off for local use) |

Binding port 80 (so `http://ytdlp.local` works with no port) needs a one-time
kernel tweak, since regular users can't bind low ports:

```bash
echo 'net.ipv4.ip_unprivileged_port_start=80' | sudo tee /etc/sysctl.d/99-ytdlp-app.conf
sudo sysctl --system
systemctl --user restart ytdlp-app   # picks up port 80
```

Until that's done the service simply skips port 80 and stays reachable at
`:4444`.

## Development

```bash
npm start                      # backend on :4444
cd frontend && npm run dev     # Vite dev server on :5173, proxying /api
npm test                       # backend tests
```

| Path | What is in it |
| --- | --- |
| `server.js` | HTTP and event-stream API |
| `src/job-command.js` | Builds the yt-dlp command, for both the queue and the preview |
| `src/lookup.js` | Turns one yt-dlp run into a video or a playlist |
| `src/download-queue.js` | Parallel jobs, progress, persistence |
| `frontend/src` | Vue 3 interface |
| `docs/` | Screenshots and the yt-dlp options reference |

## Security

The server has no authentication and binds to `127.0.0.1` only. It is built for one person on one machine: don't expose it to a network without adding authentication.
