@echo off
cd /d "%~dp0"
python exportar_site.py
start http://localhost:8000/site/
python -m http.server 8000 
