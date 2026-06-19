@echo off
chcp 65001 >nul
echo ============================================
echo   Quantum Circuit Design System
echo ============================================
echo.

echo [1/4] Building C++ Quantum Simulator...
cd quantum-simulator
if not exist build mkdir build
cd build
cmake .. -DUSE_CUDA=OFF -DBUILD_SHARED_LIBS=ON
cmake --build . --config Release
cd ..\..
echo C++ Simulator built successfully.
echo.

echo [2/4] Starting Python Optimizer Service (port 8000)...
cd optimizer-service
if not exist venv (
    python -m venv venv
    call venv\Scripts\activate
    pip install -r requirements.txt
) else (
    call venv\Scripts\activate
)
start "Optimizer Service" cmd /k "python main.py"
cd ..
echo.

timeout /t 2 /nobreak >nul

echo [3/4] Starting Julia Noise Service (port 8080)...
cd noise-service
start "Noise Service" cmd /k "julia main.jl"
cd ..
echo.

timeout /t 2 /nobreak >nul

echo [4/4] Starting React Frontend (port 5173)...
cd frontend
if not exist node_modules (
    npm install
)
start "Frontend" cmd /k "npm run dev"
cd ..
echo.

echo ============================================
echo   All services starting...
echo   Frontend:  http://localhost:5173
echo   Optimizer: http://localhost:8000
echo   Noise:     http://localhost:8080
echo ============================================
pause
