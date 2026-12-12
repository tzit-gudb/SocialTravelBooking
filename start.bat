@echo off
setlocal EnableExtensions
title Social Travel Booking - All Services Launcher

rem ------------------------------------------------------------
rem 1. Move to repository root
rem ------------------------------------------------------------
cd /d "%~dp0"

echo ============================================================
echo   SOCIAL TRAVEL BOOKING - START ALL SERVICES
echo ============================================================
echo.

rem ------------------------------------------------------------
rem 2. Check & Start Docker Services (PostgreSQL & Redis - Optional)
rem ------------------------------------------------------------
echo [1/7] Checking Docker (optional when using local pgAdmin4/PostgreSQL)...
where docker >nul 2>nul
if %errorlevel% equ 0 (
    docker info >nul 2>nul
    if %errorlevel% equ 0 (
        if exist infra\docker-compose.yml (
            echo   - Starting Docker containers (stb_postgres, stb_redis)...
            docker compose -f infra\docker-compose.yml up -d
            if %errorlevel% equ 0 (
                echo   [OK] Docker containers are up and running.
            ) else (
                echo   [WARN] Could not start Docker containers.
            )
        )
    ) else (
        echo   [INFO] Docker Desktop is not running. Using local PostgreSQL/file cache.
    )
) else (
    echo   [INFO] Docker not found. Using local PostgreSQL/file cache.
)
echo.

rem ------------------------------------------------------------
rem 3. Start Laravel API (Port 8000)
rem ------------------------------------------------------------
echo [2/7] Starting Laravel API Server (http://0.0.0.0:8000)...
start "STB - Laravel API (Port 8000)" cmd /k "title STB - Laravel API && cd /d "%~dp0apps\api" && php artisan serve --host=0.0.0.0 --port=8000"

rem ------------------------------------------------------------
rem 4. Start Laravel Reverb WebSocket Server (Port 8080)
rem ------------------------------------------------------------
echo [3/7] Starting Laravel Reverb WebSocket (ws://localhost:8080)...
start "STB - Reverb WebSocket (Port 8080)" cmd /k "title STB - Reverb WebSocket && cd /d "%~dp0apps\api" && php artisan reverb:start --debug"

rem ------------------------------------------------------------
rem 5. Start Laravel Queue Worker
rem ------------------------------------------------------------
echo [4/7] Starting Laravel Queue Worker...
start "STB - Queue Worker" cmd /k "title STB - Queue Worker && cd /d "%~dp0apps\api" && php artisan queue:work --tries=3 --timeout=60"

rem ------------------------------------------------------------
rem 6. Start Laravel Scheduler
rem ------------------------------------------------------------
echo [5/7] Starting Laravel Scheduler...
start "STB - Scheduler" cmd /k "title STB - Scheduler && cd /d "%~dp0apps\api" && php artisan schedule:work"

rem ------------------------------------------------------------
rem 7. Start Web Portal (Vite + React)
rem ------------------------------------------------------------
echo [6/7] Starting Web Portal (http://localhost:5173)...
start "STB - Web Portal (Port 5173)" cmd /k "title STB - Web Portal && cd /d "%~dp0" && pnpm dev:web"

rem ------------------------------------------------------------
rem 8. Start Mobile App (Expo)
rem ------------------------------------------------------------
echo [7/8] Starting Mobile App (Expo)...
start "STB - Mobile App (Expo)" cmd /k "title STB - Mobile App && cd /d "%~dp0" && pnpm dev:mobile"

rem ------------------------------------------------------------
rem 9. Start AI Microservice (FastAPI ONNX - Port 8001)
rem ------------------------------------------------------------
echo [8/8] Starting AI Microservice (http://127.0.0.1:8001)...
if exist "apps\ai-service\.venv\Scripts\python.exe" (
    start "STB - AI Service (Port 8001)" cmd /k "title STB - AI Service && cd /d "%~dp0apps\ai-service" && .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001"
) else (
    echo   [WARN] Chưa cài .venv cho apps\ai-service. Chạy apps\ai-service\start-ai.bat để thiết lập.
)

rem ------------------------------------------------------------
rem 10. Summary & Instructions
rem ------------------------------------------------------------
echo.
echo ============================================================
echo   ALL SERVICES HAVE BEEN LAUNCHED IN SEPARATE WINDOWS!
echo ============================================================
echo   - Backend API:       http://localhost:8000/api/v1
echo   - AI Microservice:   http://127.0.0.1:8001/health
echo   - Reverb WebSocket:  ws://localhost:8080
echo   - Queue Worker:      php artisan queue:work
echo   - Scheduler:         php artisan schedule:work
echo   - Web Portal:        http://localhost:5173
echo   - Mobile App (Expo): Open Expo Go on your phone
echo ============================================================
echo   De dung cac dich vu:
echo   - Dong truc tiep tung cua so Terminal tuong ung, hoac
echo   - Chay file stop.bat
echo ============================================================
echo.
pause
