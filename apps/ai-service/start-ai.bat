@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    echo [AI Service] Creating Python virtual environment...
    python -m venv .venv
    .venv\Scripts\pip.exe install --upgrade pip
    .venv\Scripts\pip.exe install -r requirements.txt
)
echo [AI Service] Starting FastAPI ONNX INT8 server on http://127.0.0.1:8001 ...
.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8001
