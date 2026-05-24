"""
Cross-check local folder contents against scanned posts in the database.
Identifies missing posts (scanned but not present locally).
"""

from pathlib import Path

from db import database as db
from core.paths import post_id_from_folder_name


async def crosscheck_creator(creator_db_id: int) -> dict:
    creator = await db.get_creator(creator_db_id)
    if not creator:
        return {"error": "Creator not found"}

    download_dir = Path(creator["download_dir"])
    posts = await db.list_posts(creator_db_id)

    if not posts:
        return {
            "creator_id": creator_db_id,
            "scanned_total": 0,
            "local_total": 0,
            "missing": [],
            "extra_local": [],
        }

    # Build set of post_ids found locally
    local_post_ids: set[str] = set()
    if download_dir.exists():
        for entry in download_dir.iterdir():
            pid = post_id_from_folder_name(entry.name)
            if pid:
                local_post_ids.add(pid)

    db_post_ids = {str(p["post_id"]) for p in posts}

    missing = [
        {"post_id": p["post_id"], "title": p["title"], "date": p["date"], "url": p["post_url"]}
        for p in posts
        if str(p["post_id"]) not in local_post_ids and not p["is_locked"]
    ]

    extra_local = sorted(local_post_ids - db_post_ids)

    return {
        "creator_id": creator_db_id,
        "creator_name": creator.get("display_name") or creator["creator_id"],
        "download_dir": str(download_dir),
        "scanned_total": len(posts),
        "local_total": len(local_post_ids),
        "missing": missing,
        "extra_local": extra_local,
    }
