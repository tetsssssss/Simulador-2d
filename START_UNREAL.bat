@echo off
rem Inicia o relay local do MatchBridge (so 127.0.0.1). Requer Node.js 22+. Veja docs/unreal/README.md.
rem Origens aceitas: o app servido por START_APP.bat (porta 8765). Para outra porta: set ASU_ORIGINS=http://localhost:PORTA
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale Node.js 22 ou superior para usar a opcao Unreal. O PlayCanvas continua funcionando sem ele.
  pause
  goto :eof
)
node tools\matchbridge\relay.mjs 8777
pause
