@echo off
setlocal
cd /d "%~dp0"
title Transcritor de Reels

where node >nul 2>nul
if errorlevel 1 goto sem_node

if exist "node_modules\express\package.json" goto iniciar
echo Instalando dependencias - so na primeira vez, pode levar alguns minutos...
call npm install --omit=dev --no-audit --no-fund
if errorlevel 1 goto falha_instalacao

:iniciar
if not defined ABRIR_NAVEGADOR set ABRIR_NAVEGADOR=1
echo Iniciando o Transcritor de Reels...
node src\server.js
echo.
echo O servidor foi encerrado.
pause
exit /b 0

:sem_node
echo Node.js nao encontrado. Instale a versao LTS em https://nodejs.org e rode este arquivo de novo.
pause
exit /b 1

:falha_instalacao
echo Falha ao instalar as dependencias. Verifique a internet e rode este arquivo de novo.
pause
exit /b 1
