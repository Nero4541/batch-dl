@echo off
cd /d "%~dp0"

where uv >nul 2>&1
if %errorlevel% == 0 (
    echo [batch-dl] uv found. Creating virtual environment with uv...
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
) else (
    echo [batch-dl] uv not found. Falling back to pip + venv...
    python -m venv .venv
    if %errorlevel% neq 0 (
        echo [batch-dl] ERROR: python not found or venv creation failed.
        pause
        exit /b 1
    )
    echo [batch-dl] Installing dependencies...
    .venv\Scripts\pip install ^
        fastapi ^
        "uvicorn[standard]" ^
        aiosqlite ^
        aiofiles ^
        python-multipart ^
        gallery-dl ^
        curl-cffi ^
        keyring
)

echo.
echo Setup complete. Run start.bat to launch.
pause
