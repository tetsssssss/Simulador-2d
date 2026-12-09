@echo off
rem Compila e empacota o espectador Unreal (Windows). Requer Unreal Engine 5.8 e Visual Studio 2022 Build Tools (C++).
rem Para outra pasta do engine: set UE_ROOT=D:\Epic\UE_5.8
cd /d "%~dp0"
if "%UE_ROOT%"=="" set "UE_ROOT=C:\Program Files\Epic Games\UE_5.8"
if not exist "unreal\SportAmericans\Content\Athletes\Football" (
  echo Importando os atletas...
  rem o import precisa do modulo do editor ja compilado
  call "%UE_ROOT%\Engine\Build\BatchFiles\Build.bat" SportAmericansEditor Win64 Development "-Project=%~dp0unreal\SportAmericans\SportAmericans.uproject" -WaitMutex
  call "%~dp0IMPORT_UNREAL.bat"
)
call "%UE_ROOT%\Engine\Build\BatchFiles\RunUAT.bat" BuildCookRun "-project=%~dp0unreal\SportAmericans\SportAmericans.uproject" -platform=Win64 -clientconfig=Development -build -cook -stage -pak -archive "-archivedirectory=%~dp0unreal\SportAmericans\Build\Package" -unattended -utf8output
if errorlevel 1 (
  echo Falhou. Veja as mensagens acima.
) else (
  echo Pronto: unreal\SportAmericans\Build\Package\Windows\
  echo Aponte unreal\viewer.config.json para ...\Windows\SportAmericans\Binaries\Win64\SportAmericans.exe
)
pause
