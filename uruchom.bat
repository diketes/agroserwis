@echo off
rem Podglad nowej strony Agroserwis z lokalnego serwera: ten komputer (127.0.0.1) i domowe Wi-Fi (adres w oknie serwera).
rem Przez http filmy YouTube graja w okienku na stronie; z samego pliku otwieraja sie na YouTube.
rem Zamkniecie okna "Agroserwis - podglad" zatrzymuje serwer.
cd /d "%~dp0"
start "Agroserwis - podglad (zamknij, aby zatrzymac)" /min python narzedzia\serwer.py 5180 0.0.0.0
timeout /t 2 /nobreak >nul
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if exist "%EDGE%" (
  start "" "%EDGE%" --new-window "http://127.0.0.1:5180/"
) else (
  start "" "http://127.0.0.1:5180/"
)
