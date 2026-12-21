@echo off
rem Dream Desk sin compilar: instala lo necesario la primera vez y abre la app.
cd /d "%~dp0"
where python >nul 2>nul || (echo Necesitas Python 3: https://www.python.org/downloads/  ^(marca "Add python.exe to PATH"^) & pause & exit /b)
if not exist .venv (
  python -m venv .venv
  .venv\Scripts\pip install -q -r requirements.txt
  powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\Dream Desk.lnk'); $s.TargetPath='%~dp0.venv\Scripts\pythonw.exe'; $s.Arguments='\"%~dp0dreamdesk.py\"'; $s.WorkingDirectory='%~dp0'; $s.IconLocation='%~dp0dreamdesk.ico'; $s.Save()"
  echo Listo: tienes un acceso directo "Dream Desk" en el escritorio.
)
start "" .venv\Scripts\pythonw.exe dreamdesk.py
