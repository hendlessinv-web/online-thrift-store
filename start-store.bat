@echo off
title Online Thrift Store - backend + frontend
cd /d "%~dp0"
echo Starting the store backend at http://localhost:8000/
echo Admin panel: http://localhost:8000/admin  (first run: admin / admin123 - change it!)
echo Leave this window open while you browse. Close it to stop the server.
start "" http://localhost:8000/
py backend\server.py
pause
