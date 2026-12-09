@echo off
rem Importa os atletas de exports\anim para o projeto Unreal (Content\Athletes). BUILD_UNREAL.bat chama isto quando falta.
cd /d "%~dp0"
if "%UE_ROOT%"=="" set "UE_ROOT=C:\Program Files\Epic Games\UE_5.8"
set "HERE=%~dp0"
set "HERE=%HERE:\=/%"
"%UE_ROOT%\Engine\Binaries\Win64\UnrealEditor-Cmd.exe" "%HERE%unreal/SportAmericans/SportAmericans.uproject" -run=pythonscript "-script=%HERE%unreal/tools/import_athletes.py" -EnablePlugins=PythonScriptPlugin -unattended -nosplash
