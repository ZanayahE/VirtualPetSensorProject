@echo off
title PawPulse Pet Website Server
echo Starting PawPulse Pet Website at http://localhost:8080 ...
start "" http://localhost:8080
"%USERPROFILE%\.platformio\penv\Scripts\python.exe" -m http.server 8080 --directory "%~dp0"
