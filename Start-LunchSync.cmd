@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 or newer first.
  pause
  exit /b 1
)
set "RUN_PNPM=pnpm"
where pnpm.cmd >nul 2>&1
if errorlevel 1 set "RUN_PNPM=npx --yes pnpm@11.25.0"
if not exist "apps\api\node_modules\@nestjs\core\package.json" (
  call %RUN_PNPM% install --frozen-lockfile
  if errorlevel 1 goto failed
)
if not exist "apps\api\dist\main.js" goto build
if exist "apps\web\dist\index.html" goto serve
:build
call %RUN_PNPM% build
if errorlevel 1 goto failed
:serve
set "HOST=127.0.0.1"
set "PORT=3000"
echo Wait for LunchSync to start, then open http://127.0.0.1:3000/
node apps\api\dist\main.js
if errorlevel 1 goto failed
exit /b 0
:failed
echo LunchSync could not start. Check the output above.
pause
exit /b 1
