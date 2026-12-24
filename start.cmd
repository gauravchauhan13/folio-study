@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" goto setup
if not exist ".models\model.onnx" goto setup
if not exist "dist\index.html" goto setup
echo Open http://127.0.0.1:8765 in your browser. Press Ctrl+C to stop Folio.
".venv\Scripts\python.exe" -m uvicorn folio.server:app --host 127.0.0.1 --port 8765
if errorlevel 1 pause
exit /b
:setup
echo Run the setup steps in README.md before starting Folio.
pause

