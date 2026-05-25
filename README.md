# Batch-DL

A web-based gallery-dl manager with a dark-themed browser UI. Scan creators on Pixiv Fanbox, Fantia, Pixiv, and any other gallery-dl supported site — then selectively download posts, track what you already have, and cross-check your local folders.

![Python](https://img.shields.io/badge/Python-3.11+-blue) ![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-green) ![gallery-dl](https://img.shields.io/badge/gallery--dl-1.28+-orange)

---

## Features

- **Scan before downloading** — preview all posts with metadata (title, date, file count) before committing to a download
- **Selective download** — check individual posts and add them to the queue; no forced bulk downloads
- **Cross-check** — compare your local download folder against scanned posts to find anything missing
- **Real-time progress** — scan and download output streams live to the browser via WebSocket
- **Cloudflare / 403 fix** — uses `curl-cffi` as the HTTP backend to bypass bot protection on Fanbox and Fantia
- **Cookie support** — paste session cookies for authenticated (paid/members-only) content
- **Cross-platform** — works on Windows, macOS, and Linux; no OS-specific dependencies
- **Dark theme** — clean GitHub-dark UI, no build step required

### Supported platforms

| Platform | URL example |
|---|---|
| Pixiv Fanbox | `https://www.fanbox.cc/@username` |
| Fantia | `https://fantia.jp/fanclubs/123` |
| Pixiv | `https://www.pixiv.net/users/123` |
| Any gallery-dl source | Twitter/X, Patreon, Kemono, etc. |

---

## Requirements

- [Python 3.11+](https://python.org)
- [uv](https://github.com/astral-sh/uv) *(optional, recommended)* — faster installs; falls back to `pip` automatically
- [gallery-dl](https://github.com/mikf/gallery-dl) — installed automatically as a dependency

---

## Setup

### Clone the repository

```bash
git clone https://github.com/Nero4541/Batch-DL.git
cd Batch-DL
```

### First time

```bat
setup.bat
```

This creates a `.venv` virtual environment and installs all dependencies. If `uv` is installed it will be used automatically; otherwise it falls back to `python -m venv` + `pip`.

On Linux / macOS:

```bash
# with uv (recommended)
uv venv --python 3.11
uv pip install fastapi "uvicorn[standard]" aiosqlite aiofiles python-multipart gallery-dl curl-cffi keyring

# without uv
python3 -m venv .venv
.venv/bin/pip install fastapi "uvicorn[standard]" aiosqlite aiofiles python-multipart gallery-dl curl-cffi keyring
```

### Running

```bat
start.bat
```

Then open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser.

On Linux / macOS:

```bash
.venv/bin/python main.py
```

---

## Usage

### 1 — Add a creator

Go to **Creators** → paste the creator's URL → click **Add**.

The platform is detected automatically. A download directory is created under your configured default (default: `~/Downloads/batch-dl/platform/creator`).

### 2 — Scan

Go to **Scan** → select the creator → click **Start Scan**.

gallery-dl runs in `--simulate` mode and streams post metadata in real time. No files are downloaded during a scan. When the scan completes, all posts are listed with checkboxes.

### 3 — Download

Check the posts you want → click **Add to Queue** → go to **Downloads** → click **▶ Start Queue**.

Progress lines from gallery-dl appear live in the UI.

### 4 — Cross-check

Go to **Cross-check** → select a creator → click **Run Cross-check**.

The app reads your local download folder and matches folder names against scanned post IDs. It reports:
- **Missing** — posts in the database but not found locally (with direct links to download)
- **Extra local** — folder IDs that exist locally but aren't in the scan database

> Folder names must start with `[post_id]` or `post_id_` for the match to work.

---

## Settings

| Setting | Default | Description |
|---|---|---|
| Default download directory | `~/Downloads/batch-dl` | Root folder for all downloads |
| Concurrent downloads | `2` | Max parallel downloads (Fanbox/Fantia are hard-capped at 1) |
| Filename template | *(gallery-dl default)* | gallery-dl filename format string |
| Use curl-cffi | On | Bypass Cloudflare / bot protection |
| Verify SSL certificates | On | **Uncheck** on corporate networks with SSL inspection |
| Rate limits | 1s (Fanbox/Fantia) | Seconds between requests per platform |
| Cookies | *(empty)* | Session cookies for paid content |

### SSL errors on corporate networks

If scans fail with SSL errors, go to **Settings → Network** and uncheck **Verify SSL certificates**. This is common on networks that use certificate inspection proxies (the same reason `uv` needs `--system-certs`).

### Getting cookies

1. Log in to the platform in your browser
2. Open DevTools → **Application** → **Cookies**
3. Copy the relevant cookie value:

| Platform | Cookie name |
|---|---|
| Fanbox | `FANBOXSESSID` |
| Fantia | `_session_id` |
| Pixiv | `PHPSESSID` |

Paste the full `name=value` string into the corresponding field in **Settings → Cookies**.

---

## Project structure

```
Batch-DL/
├── main.py                  # Entry point (uvicorn)
├── pyproject.toml           # Dependencies
├── setup.bat / start.bat    # Windows helpers
│
├── db/
│   └── database.py          # SQLite — creators, posts, downloads, settings
│
├── core/
│   ├── runner.py            # gallery-dl subprocess wrapper (scan + download)
│   ├── scanner.py           # Scan orchestration + WebSocket events
│   ├── downloader.py        # Download queue with concurrency control
│   ├── crosscheck.py        # Local folder vs database comparison
│   └── paths.py             # Platform detection, post ID extraction
│
├── api/
│   ├── app.py               # FastAPI app + static file serving
│   ├── ws.py                # WebSocket broadcast manager
│   └── routes/              # creators, scan, downloads, crosscheck, settings
│
└── frontend/
    ├── index.html           # SPA shell
    ├── css/app.css          # Dark theme
    └── js/
        ├── app.js           # Page router
        ├── api.js           # REST API client
        ├── ws.js            # WebSocket client (auto-reconnect)
        └── pages/           # dashboard, creators, scan, downloads, crosscheck, settings
```

---

## Architecture notes

- gallery-dl is **never imported** — all interaction is via CLI subprocess (`python -m gallery_dl`)
- Scans use `--simulate --dump-json`; downloads use `--verbose`
- gallery-dl stdout is parsed as newline-delimited JSON during scans; stderr is streamed to the UI log
- WebSocket events push real-time updates; the browser never polls
- SQLite with WAL mode and foreign keys; no ORM

---

## License

MIT
