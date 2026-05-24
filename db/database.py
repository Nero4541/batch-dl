import aiosqlite
from contextlib import asynccontextmanager
from pathlib import Path

DB_PATH = Path(__file__).parent.parent / "data" / "batch_dl.db"


@asynccontextmanager
async def get_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        await db.execute("PRAGMA journal_mode=WAL")
        await db.execute("PRAGMA foreign_keys=ON")
        yield db


async def init_db():
    async with get_db() as db:
        await db.executescript("""
            CREATE TABLE IF NOT EXISTS creators (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                url         TEXT NOT NULL UNIQUE,
                platform    TEXT NOT NULL,
                creator_id  TEXT NOT NULL,
                display_name TEXT,
                download_dir TEXT NOT NULL,
                added_at    TEXT DEFAULT (datetime('now')),
                last_scanned TEXT
            );

            CREATE TABLE IF NOT EXISTS posts (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                creator_db_id INTEGER NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
                post_id       TEXT NOT NULL,
                post_url      TEXT,
                title         TEXT,
                date          TEXT,
                file_count    INTEGER DEFAULT 0,
                is_locked     INTEGER DEFAULT 0,
                scanned_at    TEXT DEFAULT (datetime('now')),
                UNIQUE(creator_db_id, post_id)
            );

            CREATE TABLE IF NOT EXISTS downloads (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                creator_db_id INTEGER REFERENCES creators(id) ON DELETE CASCADE,
                post_db_id    INTEGER REFERENCES posts(id) ON DELETE SET NULL,
                post_id       TEXT,
                post_title    TEXT,
                url           TEXT NOT NULL,
                output_dir    TEXT NOT NULL,
                status        TEXT DEFAULT 'pending',
                started_at    TEXT,
                completed_at  TEXT,
                error         TEXT,
                added_at      TEXT DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS settings (
                key   TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
        """)
        await db.commit()
        await _init_default_settings(db)


async def _init_default_settings(db: aiosqlite.Connection):
    defaults = {
        "concurrent_downloads": "2",
        "use_curl_cffi": "true",
        "ssl_verify": "true",
        "default_download_dir": str(Path.home() / "Downloads" / "batch-dl"),
        "fanbox_cookie": "",
        "fantia_cookie": "",
        "pixiv_cookie": "",
        "filename_template": "",
        "rate_limit_fanbox": "1",
        "rate_limit_fantia": "1",
        "rate_limit_other": "0",
    }
    for key, value in defaults.items():
        await db.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
            (key, value),
        )
    await db.commit()


# ── Settings ──────────────────────────────────────────────────────────────────

async def get_all_settings() -> dict[str, str]:
    async with get_db() as db:
        async with db.execute("SELECT key, value FROM settings") as cur:
            rows = await cur.fetchall()
            return {r["key"]: r["value"] for r in rows}


async def get_setting(key: str) -> str | None:
    async with get_db() as db:
        async with db.execute("SELECT value FROM settings WHERE key=?", (key,)) as cur:
            row = await cur.fetchone()
            return row["value"] if row else None


async def update_settings(updates: dict[str, str]):
    async with get_db() as db:
        for key, value in updates.items():
            await db.execute(
                "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
                (key, value),
            )
        await db.commit()


# ── Creators ──────────────────────────────────────────────────────────────────

async def list_creators() -> list[dict]:
    async with get_db() as db:
        async with db.execute(
            "SELECT *, (SELECT COUNT(*) FROM posts WHERE creator_db_id=creators.id) AS post_count FROM creators ORDER BY added_at DESC"
        ) as cur:
            rows = await cur.fetchall()
            return [dict(r) for r in rows]


async def get_creator(creator_id: int) -> dict | None:
    async with get_db() as db:
        async with db.execute("SELECT * FROM creators WHERE id=?", (creator_id,)) as cur:
            row = await cur.fetchone()
            return dict(row) if row else None


async def add_creator(url: str, platform: str, creator_id: str, display_name: str, download_dir: str) -> int:
    async with get_db() as db:
        cur = await db.execute(
            "INSERT INTO creators (url, platform, creator_id, display_name, download_dir) VALUES (?, ?, ?, ?, ?)",
            (url, platform, creator_id, display_name, download_dir),
        )
        await db.commit()
        return cur.lastrowid


async def delete_creator(creator_id: int):
    async with get_db() as db:
        await db.execute("DELETE FROM creators WHERE id=?", (creator_id,))
        await db.commit()


async def update_creator_scanned(creator_id: int):
    async with get_db() as db:
        await db.execute(
            "UPDATE creators SET last_scanned=datetime('now') WHERE id=?",
            (creator_id,),
        )
        await db.commit()


# ── Posts ─────────────────────────────────────────────────────────────────────

async def upsert_post(creator_db_id: int, post_id: str, post_url: str | None,
                      title: str | None, date: str | None,
                      file_count: int, is_locked: bool) -> int:
    async with get_db() as db:
        cur = await db.execute(
            """INSERT INTO posts (creator_db_id, post_id, post_url, title, date, file_count, is_locked, scanned_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
               ON CONFLICT(creator_db_id, post_id) DO UPDATE SET
                 post_url=excluded.post_url, title=excluded.title, date=excluded.date,
                 file_count=excluded.file_count, is_locked=excluded.is_locked,
                 scanned_at=excluded.scanned_at""",
            (creator_db_id, post_id, post_url, title, date, file_count, int(is_locked)),
        )
        await db.commit()
        return cur.lastrowid


async def list_posts(creator_db_id: int) -> list[dict]:
    async with get_db() as db:
        async with db.execute(
            "SELECT * FROM posts WHERE creator_db_id=? ORDER BY date DESC, post_id DESC",
            (creator_db_id,),
        ) as cur:
            rows = await cur.fetchall()
            return [dict(r) for r in rows]


async def get_post(post_db_id: int) -> dict | None:
    async with get_db() as db:
        async with db.execute("SELECT * FROM posts WHERE id=?", (post_db_id,)) as cur:
            row = await cur.fetchone()
            return dict(row) if row else None


# ── Downloads ─────────────────────────────────────────────────────────────────

async def add_download(creator_db_id: int, post_db_id: int | None,
                       post_id: str, post_title: str,
                       url: str, output_dir: str) -> int:
    async with get_db() as db:
        cur = await db.execute(
            """INSERT INTO downloads
               (creator_db_id, post_db_id, post_id, post_title, url, output_dir, status)
               VALUES (?, ?, ?, ?, ?, ?, 'pending')""",
            (creator_db_id, post_db_id, post_id, post_title, url, output_dir),
        )
        await db.commit()
        return cur.lastrowid


async def update_download_status(dl_id: int, status: str, error: str | None = None):
    async with get_db() as db:
        if status == "downloading":
            await db.execute(
                "UPDATE downloads SET status=?, started_at=datetime('now') WHERE id=?",
                (status, dl_id),
            )
        elif status in ("done", "failed"):
            await db.execute(
                "UPDATE downloads SET status=?, completed_at=datetime('now'), error=? WHERE id=?",
                (status, error, dl_id),
            )
        else:
            await db.execute("UPDATE downloads SET status=? WHERE id=?", (status, dl_id))
        await db.commit()


async def list_downloads(status: str | None = None, limit: int = 200) -> list[dict]:
    async with get_db() as db:
        if status:
            async with db.execute(
                "SELECT * FROM downloads WHERE status=? ORDER BY added_at DESC LIMIT ?",
                (status, limit),
            ) as cur:
                rows = await cur.fetchall()
        else:
            async with db.execute(
                "SELECT * FROM downloads ORDER BY added_at DESC LIMIT ?", (limit,)
            ) as cur:
                rows = await cur.fetchall()
        return [dict(r) for r in rows]


async def clear_completed_downloads():
    async with get_db() as db:
        await db.execute("DELETE FROM downloads WHERE status IN ('done', 'failed')")
        await db.commit()
