@echo off
cd /d "%~dp0"
echo [batch-dl] Creating virtual environment with uv...
uv venv
echo [batch-dl] Installing dependencies...
uv pip install --system-certs ^
    fastapi ^
    "uvicorn[standard]" ^
    aiosqlite ^
    aiofiles ^
    python-multipart ^
    gallery-dl ^
    curl-cffi ^
    keyring
echo.
echo Setup complete. Run start.bat to launch.
pause
