@echo off
setlocal EnableExtensions

rem Build and install TokenTracker for Windows (per-user, no admin required).
rem Uses Inno Setup 6 (TokenTracker.iss) when available, or mirrors directly
rem into %LOCALAPPDATA%\Programs\TokenTracker with a Start Menu shortcut.
rem
rem Usage: build-and-install-win.bat [options]
rem   --no-launch    Do not launch TokenTracker.exe after installing
rem   --no-pause     Do not wait for a keypress before exiting
rem   --direct       Skip Inno Setup and mirror directly to %LOCALAPPDATA%\Programs\TokenTracker
rem   --skip-npm-ci  Reuse existing dashboard\node_modules if present
rem   --help         Show this usage message

set "NO_LAUNCH=0"
set "NO_PAUSE=0"
set "FORCE_DIRECT=0"
set "SKIP_NPM_CI=0"

:parse_args
if "%~1"=="" goto :args_done
if /I "%~1"=="--no-launch" set "NO_LAUNCH=1" & shift & goto :parse_args
if /I "%~1"=="--no-pause" set "NO_PAUSE=1" & shift & goto :parse_args
if /I "%~1"=="--direct" set "FORCE_DIRECT=1" & shift & goto :parse_args
if /I "%~1"=="--skip-npm-ci" set "SKIP_NPM_CI=1" & shift & goto :parse_args
if /I "%~1"=="--help" goto :usage
if /I "%~1"=="-h" goto :usage
if "%~1"=="/?" goto :usage
echo ERROR: Unknown option: %~1
goto :usage_error

:usage
echo Usage: %~nx0 [--no-launch] [--no-pause] [--direct] [--skip-npm-ci]
exit /b 0

:usage_error
echo Usage: %~nx0 [--no-launch] [--no-pause] [--direct] [--skip-npm-ci]
exit /b 2

:args_done
set "REPO_ROOT=%~dp0"
if "%REPO_ROOT:~-1%"=="\" set "REPO_ROOT=%REPO_ROOT:~0,-1%"
set "PUBLISH_DIR=%REPO_ROOT%\TokenTrackerWin\publish"
set "EMBED_DIR=%REPO_ROOT%\TokenTrackerWin\EmbeddedServer"
set "INSTALL_DIR=%LOCALAPPDATA%\Programs\TokenTracker"
set "CSPROJ=%REPO_ROOT%\TokenTrackerWin\TokenTrackerWin.csproj"
set "BUNDLE_SCRIPT=%REPO_ROOT%\TokenTrackerWin\scripts\bundle-node.ps1"
set "ISS_SCRIPT=%REPO_ROOT%\TokenTrackerWin\installer\TokenTracker.iss"

pushd "%REPO_ROOT%" >nul 2>&1
if errorlevel 1 echo ERROR: Failed to enter repo root: %REPO_ROOT% & goto :fail_nopop

echo.
echo === TokenTracker Windows Build ^& Install ===
echo Repo root:   %REPO_ROOT%
echo Install dir: %INSTALL_DIR%
echo.

rem Verify required build tools are on PATH.
where node >nul 2>&1
if errorlevel 1 echo ERROR: node not found on PATH. Install Node.js 20+ and try again. & goto :fail
where npm >nul 2>&1
if errorlevel 1 echo ERROR: npm not found on PATH. Install Node.js 20+ and try again. & goto :fail
where dotnet >nul 2>&1
if errorlevel 1 echo ERROR: dotnet not found on PATH. Install the .NET 8 SDK and try again. & goto :fail
set "PS_EXE="
where pwsh >nul 2>&1
if not errorlevel 1 set "PS_EXE=pwsh"
if not defined PS_EXE (
    where powershell >nul 2>&1
    if not errorlevel 1 set "PS_EXE=powershell"
)
if not defined PS_EXE echo ERROR: Neither pwsh nor powershell found on PATH. & goto :fail
rem Fallback to Windows PowerShell 5.1 only when PowerShell 7 (pwsh) is not installed;
rem clear PSModulePath so a parent pwsh shell cannot shadow PS 5.1 built-in modules (e.g. Get-FileHash).
if /I "%PS_EXE%"=="powershell" set "PSModulePath="

set "APP_VERSION="
for /f "usebackq delims=" %%V in (`node -p "require('./package.json').version"`) do set "APP_VERSION=%%V"
if not defined APP_VERSION echo ERROR: Could not read version from package.json. & goto :fail
echo Version:     %APP_VERSION%
echo.

rem Step 1: Install dashboard dependencies.
if "%SKIP_NPM_CI%"=="1" if exist "%REPO_ROOT%\dashboard\node_modules" goto :skip_npm_ci
echo [1/6] Installing dashboard dependencies...
call npm ci --prefix dashboard --no-audit --no-fund
if errorlevel 1 echo ERROR: dashboard npm ci failed. & goto :fail
goto :step2

:skip_npm_ci
echo [1/6] Skipping dashboard npm ci -- reusing dashboard\node_modules.

:step2
rem Step 2: Build dashboard with Windows pet and quota entries enabled.
echo [2/6] Building dashboard (TOKENTRACKER_BUILD_PET=1)...
set "TOKENTRACKER_BUILD_PET=1"
call npm run dashboard:build
if errorlevel 1 echo ERROR: dashboard build failed. & goto :fail

rem Step 3: Bundle pinned Node.js + CLI + built dashboard into EmbeddedServer.
echo [3/6] Bundling EmbeddedServer...
set "NODE_CACHE_DIR=%LOCALAPPDATA%\TokenTracker\build-cache\ttnode-22.22.2"
%PS_EXE% -NoProfile -ExecutionPolicy Bypass -File "%BUNDLE_SCRIPT%"
if errorlevel 1 echo ERROR: bundle-node.ps1 failed. & goto :fail

rem Step 4: Publish self-contained win-x64 TokenTracker executable.
echo [4/6] Publishing TokenTrackerWin (Release, win-x64, self-contained)...
if exist "%PUBLISH_DIR%" rmdir /s /q "%PUBLISH_DIR%"
if exist "%PUBLISH_DIR%" echo ERROR: Failed to remove stale publish directory: %PUBLISH_DIR% & goto :fail
dotnet publish "%CSPROJ%" -c Release -r win-x64 --self-contained true -o "%PUBLISH_DIR%"
if errorlevel 1 echo ERROR: dotnet publish failed. & goto :fail

rem Step 5: Stage EmbeddedServer next to TokenTracker.exe and verify required files.
echo [5/6] Staging EmbeddedServer and verifying build output...
robocopy "%EMBED_DIR%" "%PUBLISH_DIR%\EmbeddedServer" /MIR /NFL /NDL /NJH /NJS /NC /NS
if errorlevel 8 echo ERROR: robocopy failed while staging EmbeddedServer. & goto :fail

if not exist "%PUBLISH_DIR%\TokenTracker.exe" echo ERROR: Missing TokenTracker.exe in publish output. & goto :fail
if not exist "%PUBLISH_DIR%\EmbeddedServer\node.exe" echo ERROR: Missing EmbeddedServer\node.exe. & goto :fail
if not exist "%PUBLISH_DIR%\EmbeddedServer\tokentracker\bin\tracker.js" echo ERROR: Missing EmbeddedServer\tokentracker\bin\tracker.js. & goto :fail
if not exist "%PUBLISH_DIR%\EmbeddedServer\tokentracker\dashboard\dist\index.html" echo ERROR: Missing dashboard\dist\index.html. & goto :fail
if not exist "%PUBLISH_DIR%\EmbeddedServer\tokentracker\dashboard\dist\quota.html" echo ERROR: Missing dashboard\dist\quota.html. & goto :fail

rem Step 6: Install via Inno Setup 6 when present, or mirror directly per-user.
set "ISCC_EXE="
if "%FORCE_DIRECT%"=="1" goto :install_direct
if not defined ISCC_EXE if exist "%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe" set "ISCC_EXE=%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe"
if not defined ISCC_EXE if exist "%ProgramFiles%\Inno Setup 6\ISCC.exe" set "ISCC_EXE=%ProgramFiles%\Inno Setup 6\ISCC.exe"
if not defined ISCC_EXE if exist "%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe" set "ISCC_EXE=%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe"
if not defined ISCC_EXE for /f "usebackq delims=" %%I in (`where ISCC.exe 2^>nul`) do if not defined ISCC_EXE set "ISCC_EXE=%%I"
if not defined ISCC_EXE goto :install_direct

echo [6/6] Compiling and running Inno Setup installer...
"%ISCC_EXE%" "/DMyAppVersion=%APP_VERSION%" "%ISS_SCRIPT%"
if errorlevel 1 echo ERROR: Inno Setup compilation failed. & goto :fail
set "SETUP_EXE=%REPO_ROOT%\TokenTrackerWin\installer\Output\TokenTracker-Setup-v%APP_VERSION%.exe"
if not exist "%SETUP_EXE%" echo ERROR: Installer not found at %SETUP_EXE%. & goto :fail
"%SETUP_EXE%" /SILENT /CLOSEAPPLICATIONS /FORCECLOSEAPPLICATIONS /NORESTART
if errorlevel 1 echo ERROR: Installer exited with an error. & goto :fail
goto :install_done

:install_direct
echo [6/6] Installing directly to %INSTALL_DIR%...
taskkill /IM TokenTracker.exe /T >nul 2>&1
timeout /t 2 /nobreak >nul
taskkill /F /IM TokenTracker.exe /T >nul 2>&1
set "TT_INSTALL_DIR=%INSTALL_DIR%"
%PS_EXE% -NoProfile -ExecutionPolicy Bypass -Command "$prefix = [IO.Path]::GetFullPath((Join-Path $env:TT_INSTALL_DIR 'EmbeddedServer')) + [IO.Path]::DirectorySeparatorChar; Get-CimInstance Win32_Process -Filter 'Name = ''node.exe''' -ErrorAction SilentlyContinue | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"
if not exist "%INSTALL_DIR%" echo ERROR: Could not create install directory: %INSTALL_DIR% & goto :fail
robocopy "%PUBLISH_DIR%" "%INSTALL_DIR%" /MIR /NFL /NDL /NJH /NJS /NC /NS
if errorlevel 8 echo ERROR: robocopy failed while installing to %INSTALL_DIR%. & goto :fail
%PS_EXE% -NoProfile -ExecutionPolicy Bypass -Command "$sh = New-Object -ComObject WScript.Shell; $lnk = $sh.CreateShortcut((Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\TokenTracker.lnk')); $lnk.TargetPath = Join-Path $env:TT_INSTALL_DIR 'TokenTracker.exe'; $lnk.WorkingDirectory = $env:TT_INSTALL_DIR; $lnk.IconLocation = (Join-Path $env:TT_INSTALL_DIR 'TokenTracker.exe') + ',0'; $lnk.Save()"
if errorlevel 1 echo ERROR: Failed to create Start Menu shortcut. & goto :fail

:install_done
if not exist "%INSTALL_DIR%\TokenTracker.exe" echo ERROR: Installed TokenTracker.exe not found at %INSTALL_DIR%\TokenTracker.exe. & goto :fail

echo.
echo Build and install complete: %INSTALL_DIR%\TokenTracker.exe
if "%NO_LAUNCH%"=="1" goto :done_ok
echo Launching TokenTracker...
start "" "%INSTALL_DIR%\TokenTracker.exe"

:done_ok
popd >nul 2>&1
if "%NO_PAUSE%"=="0" if not defined CI pause
exit /b 0

:fail
popd >nul 2>&1
:fail_nopop
echo.
echo Build/install failed.
if "%NO_PAUSE%"=="0" if not defined CI pause
exit /b 1
