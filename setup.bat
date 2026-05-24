@echo off
cd /d "%~dp0"
echo [batch-dl] Creating virtual environment with uv...
uv venv
echo [batch-dl] Installing dependencies...
uv pip install -e . --system-certs
echo.
echo Setup complete. Run start.bat to launch.
pause
