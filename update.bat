@echo off
cd /d "%~dp0"

where git >nul 2>&1
if %errorlevel% neq 0 (
    echo [batch-dl] ERROR: git not found. Install git and try again.
    pause
    exit /b 1
)

echo [batch-dl] Checking for updates...
git fetch origin

for /f %%i in ('git rev-parse HEAD') do set LOCAL=%%i
for /f %%i in ('git rev-parse @{u} 2^>nul') do set REMOTE=%%i

if "%REMOTE%" == "" (
    echo [batch-dl] No upstream branch found. Skipping update.
    pause
    exit /b 0
)

if "%LOCAL%" == "%REMOTE%" (
    echo [batch-dl] Already up to date.
    pause
    exit /b 0
)

echo [batch-dl] Update available. Pulling latest changes...
git pull origin

echo [batch-dl] Updating dependencies...
where uv >nul 2>&1
if %errorlevel% == 0 (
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
echo Update complete. Run start.bat to launch.
pause
