@echo off
title MyVirtualPet Website Server
echo Starting MyVirtualPet Website at http://localhost:8080 ...
start /b "" cmd /c "timeout /t 1 /nobreak >nul & (start chrome http://localhost:8080 2>nul || start "" http://localhost:8080)"
"%USERPROFILE%\.platformio\penv\Scripts\python.exe" -m http.server 8080 --directory "%~dp0"
