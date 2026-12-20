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
if not exist "apps\web\dist\index.html" goto build
rem Rebuild when sources are newer than the existing build, so a restarted CMD never runs stale API code.
powershell.exe -NoProfile -NonInteractive -Command "$stamp=[Math]::Min((Get-Item 'apps\api\dist\main.js').LastWriteTimeUtc.Ticks,(Get-Item 'apps\web\dist\index.html').LastWriteTimeUtc.Ticks); $newest=(Get-ChildItem 'apps\api\src','apps\web\src','packages\contracts\src' -Recurse -File | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1).LastWriteTimeUtc.Ticks; $index=(Get-Item 'apps\web\index.html').LastWriteTimeUtc.Ticks; if ($index -gt $newest) { $newest=$index }; if ($newest -gt $stamp) { exit 1 } else { exit 0 }"
if errorlevel 1 goto build
goto serve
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
