"""
Thin async subprocess wrapper around gallery-dl.
All gallery-dl interaction goes through CLI — it is never imported as a module.
"""

import asyncio
import json
import os
import sys
from typing import AsyncGenerator, Any


def _base_cmd() -> list[str]:
    return [sys.executable, "-m", "gallery_dl"]


def _build_config_args(settings: dict[str, str], platform: str) -> list[str]:
    """Translate app settings into gallery-dl -o flags."""
    args: list[str] = []

    if settings.get("use_curl_cffi") == "true":
        args += ["-o", "extractor.http-backend=curl-cffi"]

    # SSL verification — disable if the machine uses corporate CA / cert inspection
    if settings.get("ssl_verify", "true") != "true":
        args += ["-o", "extractor.verify=false"]

    cookie_key = f"{platform}_cookie"
    cookie = settings.get(cookie_key, "").strip()
    if cookie:
        if os.path.isfile(cookie):
            # Netscape cookies.txt file — pass path directly; gallery-dl reads it natively
            args += ["-o", f"extractor.{platform}.cookies={cookie}"]
        else:
            # Inline "name=value; name2=value2" string — parse into a JSON dict so
            # gallery-dl receives a mapping rather than treating it as a file path
            cookie_dict: dict[str, str] = {}
            for part in cookie.split(";"):
                part = part.strip()
                if "=" in part:
                    k, _, v = part.partition("=")
                    cookie_dict[k.strip()] = v.strip()
            if cookie_dict:
                args += ["-o", f"extractor.{platform}.cookies={json.dumps(cookie_dict)}"]

    rate_key = f"rate_limit_{platform}" if platform in ("fanbox", "fantia") else "rate_limit_other"
    rate = settings.get(rate_key, "0").strip()
    if rate and rate != "0":
        args += ["-o", f"extractor.{platform}.sleep={rate}"]
        args += ["-o", f"extractor.{platform}.sleep-request={rate}"]

    template = settings.get("filename_template", "").strip()
    if template:
        args += ["-o", f"extractor.filename={template}"]

    return args


# ── Scan ──────────────────────────────────────────────────────────────────────

async def scan_url(
    url: str,
    settings: dict[str, str],
    platform: str,
    stop_event: asyncio.Event | None = None,
) -> AsyncGenerator[tuple[str, dict[str, Any] | None], None]:
    """
    Yield (kind, data) tuples:
      ("item", metadata_dict)  — one scanned file/post
      ("log",  {"line": str})  — stderr line for the UI log
      ("error",{"line": str})  — recognisable error line from stderr
    gallery-dl outputs [msg_type, url, keywords] where type 3=Url, 6=Queue.
    """
    cmd = (
        _base_cmd()
        + ["--simulate", "--dump-json"]
        + _build_config_args(settings, platform)
        + ["-o", "extractor.sleep=0"]  # no file-download delay during simulate
        + [url]
    )

    proc = await asyncio.create_subprocess_exec(
        *cmd,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )

    # Merge stdout and stderr into a single queue so both streams are yielded
    # in real-time — previously stderr was buffered until exit, causing the log
    # to appear empty while gallery-dl was printing cookie/auth warnings.
    _DONE = object()
    queue: asyncio.Queue = asyncio.Queue()

    async def _read_stdout():
        async for raw in proc.stdout:
            await queue.put(("stdout", raw))
        await queue.put(("stdout", _DONE))

    async def _read_stderr():
        async for raw in proc.stderr:
            await queue.put(("stderr", raw))
        await queue.put(("stderr", _DONE))

    asyncio.create_task(_read_stdout())
    asyncio.create_task(_read_stderr())

    stdout_done = stderr_done = False
    killed = False
    while not (stdout_done and stderr_done):
        src, raw = await queue.get()
        if raw is _DONE:
            if src == "stdout":
                stdout_done = True
            else:
                stderr_done = True
            continue

        if stop_event and stop_event.is_set() and not killed:
            proc.kill()
            killed = True

        line = raw.decode("utf-8", errors="replace")
        if src == "stdout":
            line = line.strip()
            if not line:
                continue
            try:
                data = json.loads(line)
                if isinstance(data, list) and len(data) >= 3:
                    msg_type = data[0]
                    # gallery-dl message types: 2=Directory 3=Url 6=Queue
                    if msg_type in (3, 6):
                        keywords = data[2] if isinstance(data[2], dict) else {}
                        keywords["_url"] = data[1]
                        yield "item", keywords
                elif isinstance(data, dict):
                    yield "item", data
            except (json.JSONDecodeError, IndexError):
                pass
        else:
            line = line.rstrip()
            if line:
                kind = "error" if any(k in line.lower() for k in ("error", "warning", "failed", "ssl", "403", "401")) else "log"
                yield kind, {"line": line}

    await proc.wait()


# ── Download ──────────────────────────────────────────────────────────────────

async def download_url(
    url: str,
    output_dir: str,
    settings: dict[str, str],
    platform: str,
    stop_event: asyncio.Event | None = None,
) -> AsyncGenerator[str, None]:
    """Run gallery-dl to download a URL; yield output lines for progress tracking."""
    cmd = (
        _base_cmd()
        + ["--dest", output_dir, "--verbose"]
        + _build_config_args(settings, platform)
        + [url]
    )

    proc = await asyncio.create_subprocess_exec(
        *cmd,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.STDOUT,
    )

    async for raw in proc.stdout:
        if stop_event and stop_event.is_set():
            proc.kill()
            break
        line = raw.decode("utf-8", errors="replace").strip()
        if line:
            yield line

    await proc.wait()
    if proc.returncode and proc.returncode != 0:
        yield f"[gallery-dl exited with code {proc.returncode}]"
