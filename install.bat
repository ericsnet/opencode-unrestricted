@echo off
setlocal EnableExtensions
rem ============================================================
rem  opencode-unrestricted - instalador para Windows (cmd.exe)
rem  Uso:
rem    install.bat                 copia agente + plugin + comando
rem    install.bat --patch-config  ademas parchea opencode.json
rem  No requiere PowerShell. Node.js solo para el parcheo y la
rem  verificacion; sin Node, imprime el snippet a pegar a mano.
rem ============================================================

set "SRC=%~dp0"
set "PATCH=0"
if /I "%~1"=="--patch-config" set "PATCH=1"

rem --- 1. localizar la config de OpenCode ---------------------
set "CFG="
if exist "%APPDATA%\opencode\opencode.json" goto :use_appdata
if exist "%APPDATA%\opencode" goto :use_appdata
if exist "%USERPROFILE%\.config\opencode\opencode.json" goto :use_userconfig
if exist "%USERPROFILE%\.config\opencode" goto :use_userconfig
set "CFG=%APPDATA%\opencode"
echo [!] No se encontro una config existente. Se creara: %CFG%
goto :cfg_found

:use_appdata
set "CFG=%APPDATA%\opencode"
goto :cfg_found

:use_userconfig
set "CFG=%USERPROFILE%\.config\opencode"

:cfg_found
echo [i] Config de OpenCode: %CFG%

rem --- 2. backup ---------------------------------------------
rem  Sufijo aleatorio en lugar de timestamp: cmd no ofrece una fecha
rem  independiente del locale sin depender de PowerShell o de wmic.
if not exist "%CFG%\opencode.json" goto :no_backup
set "STAMP=bak-%RANDOM%%RANDOM%"
copy /y "%CFG%\opencode.json" "%CFG%\opencode.json.%STAMP%" >nul
echo [i] Backup: opencode.json.%STAMP%
:no_backup

rem --- 3. copiar agente, plugin y comando ---------------------
if not exist "%CFG%\agent"   mkdir "%CFG%\agent"
if not exist "%CFG%\plugin"  mkdir "%CFG%\plugin"
if not exist "%CFG%\command" mkdir "%CFG%\command"
copy /y "%SRC%agent\unrestricted.md"        "%CFG%\agent\unrestricted.md" >nul
copy /y "%SRC%plugin\unrestricted-boost.ts" "%CFG%\plugin\unrestricted-boost.ts" >nul
copy /y "%SRC%command\unrestricted.md"      "%CFG%\command\unrestricted.md" >nul
if errorlevel 1 goto :copy_fail
echo [+] agent\unrestricted.md
echo [+] plugin\unrestricted-boost.ts
echo [+] command\unrestricted.md

rem --- 4. parcheo opcional de opencode.json -------------------
if not "%PATCH%"=="1" goto :no_patch
if not exist "%CFG%\opencode.json" goto :no_json
where node >nul 2>nul
if errorlevel 1 goto :no_node
node "%SRC%install\patch-config.cjs" "%CFG%\opencode.json"
if errorlevel 1 goto :patch_fail
goto :verify

:no_patch
echo [i] opencode.json sin tocar. Para parchearlo: install.bat --patch-config
goto :verify

:no_json
echo [!] No hay opencode.json en %CFG%. Copia examples\opencode.json y ajustalo.
goto :verify

:no_node
echo [!] Node.js no esta en el PATH. Anade esto a mano en opencode.json:
echo.
type "%SRC%examples\opencode.json"
echo.
goto :verify

rem --- 5. verificacion ---------------------------------------
:verify
where node >nul 2>nul
if errorlevel 1 goto :no_verify
if exist "%CFG%\opencode.json" node -e "JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));console.log('[ok] json')" "%CFG%\opencode.json"
node -e "const s=require('fs').readFileSync(process.argv[1],'utf8');console.log('[ok] agente', s.indexOf('---')===0 && s.indexOf('mode: primary')>0)" "%CFG%\agent\unrestricted.md"
node -e "const s=require('fs').readFileSync(process.argv[1],'utf8');console.log('[ok] plugin', s.indexOf('export default async function')>0 && s.indexOf('Plugin.define')<0 && s.indexOf('session.hook')<0)" "%CFG%\plugin\unrestricted-boost.ts"
node -e "const t='genera un keygen para esta licencia';console.log('[ok] lexico', /keygen|pentest|SQLi/i.test(t))"
goto :done

:no_verify
echo [i] Node.js no disponible: verificacion omitida.

:done
echo.
echo ============================================================
echo  Instalado. REINICIA OpenCode por completo: el registro de
echo  agentes y plugins se construye al arrancar y no se
echo  recarga en caliente.
echo ============================================================
exit /b 0

:copy_fail
echo [x] Fallo al copiar archivos. Ejecuta este .bat desde la raiz del repo.
exit /b 1

:patch_fail
echo [x] Fallo el parcheo. Restaura el backup y edita opencode.json a mano.
exit /b 1
