@echo off
setlocal EnableExtensions

rem Interactive Windows CLI & account setup helper for TokenTracker-Fokss.
rem Installs selected AI CLIs, optionally saves API keys to your Windows User
rem environment (masked, never echoed or stored in the repo), launches each
rem tool login flow, and checks TokenTracker status/sync.
rem
rem Usage: setup-cli-accounts-win.bat [options]
rem   (no flags)   Open interactive menu
rem   --all        Install/sign in to all CLIs and run TokenTracker status/sync
rem   --claude     Set up Claude Code + Claude Console
rem   --gemini     Set up Gemini CLI + Google AI Studio / Cloud Console
rem   --gcloud     Set up Google Cloud CLI (gcloud) + project
rem   --codex      Set up Codex CLI + OpenAI
rem   --gh         Set up GitHub CLI (gh)
rem   --status     Run TokenTracker status and sync
rem   --hooks      Opt in to running tokentracker init --hooks
rem   --no-pause   Do not wait for a keypress before exiting
rem   --help       Show this usage message

set "DO_CLAUDE=0"
set "DO_GEMINI=0"
set "DO_GCLOUD=0"
set "DO_CODEX=0"
set "DO_GH=0"
set "DO_STATUS=0"
set "DO_HOOKS=0"
set "NO_PAUSE=0"
set "HAS_FLAG=0"

:parse_args
if "%~1"=="" goto :args_done
if /I "%~1"=="--all" set "DO_CLAUDE=1" & set "DO_GEMINI=1" & set "DO_GCLOUD=1" & set "DO_CODEX=1" & set "DO_GH=1" & set "DO_STATUS=1" & set "HAS_FLAG=1" & shift & goto :parse_args
if /I "%~1"=="--claude" set "DO_CLAUDE=1" & set "HAS_FLAG=1" & shift & goto :parse_args
if /I "%~1"=="--gemini" set "DO_GEMINI=1" & set "HAS_FLAG=1" & shift & goto :parse_args
if /I "%~1"=="--gcloud" set "DO_GCLOUD=1" & set "HAS_FLAG=1" & shift & goto :parse_args
if /I "%~1"=="--codex" set "DO_CODEX=1" & set "HAS_FLAG=1" & shift & goto :parse_args
if /I "%~1"=="--gh" set "DO_GH=1" & set "HAS_FLAG=1" & shift & goto :parse_args
if /I "%~1"=="--status" set "DO_STATUS=1" & set "HAS_FLAG=1" & shift & goto :parse_args
if /I "%~1"=="--hooks" set "DO_HOOKS=1" & set "DO_STATUS=1" & set "HAS_FLAG=1" & shift & goto :parse_args
if /I "%~1"=="--no-pause" set "NO_PAUSE=1" & shift & goto :parse_args
if /I "%~1"=="--help" goto :usage
if /I "%~1"=="-h" goto :usage
if "%~1"=="/?" goto :usage
echo ERROR: Unknown option: %~1
goto :usage_error

:usage
echo Usage: %~nx0 [--all] [--claude] [--gemini] [--gcloud] [--codex] [--gh] [--status] [--hooks] [--no-pause]
exit /b 0

:usage_error
echo Usage: %~nx0 [--all] [--claude] [--gemini] [--gcloud] [--codex] [--gh] [--status] [--hooks] [--no-pause]
exit /b 2

:args_done
set "REPO_ROOT=%~dp0"
if "%REPO_ROOT:~-1%"=="\" set "REPO_ROOT=%REPO_ROOT:~0,-1%"
set "TRACKER_BIN=%REPO_ROOT%\bin\tracker.js"

pushd "%REPO_ROOT%" >nul 2>&1
if errorlevel 1 echo ERROR: Failed to enter repo root: %REPO_ROOT% & goto :fail_nopop

where node >nul 2>&1
if errorlevel 1 echo ERROR: node not found on PATH. Install Node.js 20+ and try again. & goto :fail
where npm >nul 2>&1
if errorlevel 1 echo ERROR: npm not found on PATH. Install Node.js 20+ and try again. & goto :fail
where pwsh >nul 2>&1
if errorlevel 1 echo ERROR: pwsh (PowerShell 7+) not found on PATH. Install PowerShell 7+ and try again. & goto :fail

set "HAS_WINGET=0"
where winget >nul 2>&1
if not errorlevel 1 set "HAS_WINGET=1"

if "%HAS_FLAG%"=="1" goto :run_selected

:menu
echo.
echo === TokenTracker-Fokss CLI ^& Account Setup ===
echo   [1] Claude Code + Claude Console
echo   [2] Gemini CLI + Google AI Studio / Cloud Console
echo   [3] Google Cloud CLI (gcloud)
echo   [4] Codex CLI + OpenAI
echo   [5] GitHub CLI (gh)
echo   [6] Run ALL of the above + TokenTracker status/sync
echo   [7] TokenTracker status ^& sync (plus optional init --hooks)
echo   [0] Exit
echo.
set "CHOICE="
set /p "CHOICE=Select an option [0-7]: "
if "%CHOICE%"=="0" goto :done_ok
if "%CHOICE%"=="1" set "DO_CLAUDE=1" & goto :run_selected
if "%CHOICE%"=="2" set "DO_GEMINI=1" & goto :run_selected
if "%CHOICE%"=="3" set "DO_GCLOUD=1" & goto :run_selected
if "%CHOICE%"=="4" set "DO_CODEX=1" & goto :run_selected
if "%CHOICE%"=="5" set "DO_GH=1" & goto :run_selected
if "%CHOICE%"=="6" set "DO_CLAUDE=1" & set "DO_GEMINI=1" & set "DO_GCLOUD=1" & set "DO_CODEX=1" & set "DO_GH=1" & set "DO_STATUS=1" & goto :run_selected
if "%CHOICE%"=="7" set "DO_STATUS=1" & goto :run_selected
echo Invalid selection: %CHOICE%
goto :menu

:run_selected
if "%DO_CLAUDE%"=="1" call :setup_claude
if "%DO_GEMINI%"=="1" call :setup_gemini
if "%DO_GCLOUD%"=="1" call :setup_gcloud
if "%DO_CODEX%"=="1" call :setup_codex
if "%DO_GH%"=="1" call :setup_gh
if "%DO_STATUS%"=="1" (call :setup_tracker || goto :fail)
goto :done_ok

:setup_claude
echo.
echo --- [Claude Code + Claude Console] ---
echo Console: https://console.anthropic.com
call :ask_yes_no "Install/update @anthropic-ai/claude-code globally via npm" ANS
if "%ANS%"=="Y" call npm install -g @anthropic-ai/claude-code
call :ask_yes_no "Save ANTHROPIC_API_KEY to your Windows User environment (masked)" ANS
if "%ANS%"=="Y" call :save_secret_env ANTHROPIC_API_KEY
call :ask_yes_no "Open Claude Console in your browser" ANS
if "%ANS%"=="Y" start "" "https://console.anthropic.com"
call :ask_yes_no "Launch Claude Code login now (type /login if prompted)" ANS
if "%ANS%"=="Y" call claude
exit /b 0

:setup_gemini
echo.
echo --- [Gemini CLI + Google AI Studio / Cloud Console] ---
echo AI Studio API keys: https://aistudio.google.com/apikey
echo Cloud Console:      https://console.cloud.google.com
call :ask_yes_no "Install/update @google/gemini-cli globally via npm" ANS
if "%ANS%"=="Y" call npm install -g @google/gemini-cli
call :ask_yes_no "Save GEMINI_API_KEY to your Windows User environment (masked)" ANS
if "%ANS%"=="Y" call :save_secret_env GEMINI_API_KEY
call :ask_yes_no "Open Google AI Studio API keys page in your browser" ANS
if "%ANS%"=="Y" start "" "https://aistudio.google.com/apikey"
call :ask_yes_no "Open Google Cloud Console in your browser" ANS
if "%ANS%"=="Y" start "" "https://console.cloud.google.com"
call :ask_yes_no "Launch Gemini CLI sign-in now" ANS
if "%ANS%"=="Y" call gemini
exit /b 0

:setup_gcloud
echo.
echo --- [Google Cloud CLI (gcloud)] ---
where gcloud >nul 2>&1
if errorlevel 1 call :install_gcloud
call :refresh_path
where gcloud >nul 2>&1
if errorlevel 1 echo NOTE: gcloud is not on PATH yet. Restart your terminal after installing it from https://cloud.google.com/sdk/docs/install & exit /b 0
call :ask_yes_no "Run gcloud auth login" ANS
if "%ANS%"=="Y" call gcloud auth login
call :ask_yes_no "Run gcloud auth application-default login" ANS
if "%ANS%"=="Y" call gcloud auth application-default login
set "GCP_PROJECT="
set /p "GCP_PROJECT=Optional GOOGLE_CLOUD_PROJECT ID (press Enter to skip): "
if defined GCP_PROJECT call :save_gcp_project
exit /b 0

:install_gcloud
if "%HAS_WINGET%"=="1" winget install -e --id Google.CloudSDK
if not "%HAS_WINGET%"=="1" echo winget not found. Install manually: https://cloud.google.com/sdk/docs/install
exit /b 0

:save_gcp_project
call gcloud config set project "%GCP_PROJECT%"
set "TT_ENV_NAME=GOOGLE_CLOUD_PROJECT"
set "TT_ENV_VAL=%GCP_PROJECT%"
pwsh -NoProfile -ExecutionPolicy Bypass -Command "[Environment]::SetEnvironmentVariable($env:TT_ENV_NAME, $env:TT_ENV_VAL, 'User')"
echo Saved GOOGLE_CLOUD_PROJECT to your Windows User environment.
exit /b 0

:setup_codex
echo.
echo --- [Codex CLI + OpenAI] ---
echo OpenAI API keys: https://platform.openai.com/api-keys
call :ask_yes_no "Install/update @openai/codex globally via npm" ANS
if "%ANS%"=="Y" call npm install -g @openai/codex
call :ask_yes_no "Save OPENAI_API_KEY to your Windows User environment (masked)" ANS
if "%ANS%"=="Y" call :save_secret_env OPENAI_API_KEY
call :ask_yes_no "Open OpenAI API keys page in your browser" ANS
if "%ANS%"=="Y" start "" "https://platform.openai.com/api-keys"
call :ask_yes_no "Launch codex login now" ANS
if "%ANS%"=="Y" call codex login
exit /b 0

:setup_gh
echo.
echo --- [GitHub CLI (gh)] ---
where gh >nul 2>&1
if errorlevel 1 call :install_gh
call :refresh_path
where gh >nul 2>&1
if errorlevel 1 echo NOTE: gh is not on PATH yet. Restart your terminal after installing it from https://cli.github.com/ & exit /b 0
call :ask_yes_no "Run gh auth login" ANS
if "%ANS%"=="Y" call gh auth login
exit /b 0

:install_gh
if "%HAS_WINGET%"=="1" winget install -e --id GitHub.cli
if not "%HAS_WINGET%"=="1" echo winget not found. Install manually: https://cli.github.com/
exit /b 0

:setup_tracker
echo.
echo --- [TokenTracker Status ^& Sync] ---
if not exist "%TRACKER_BIN%" echo ERROR: Missing %TRACKER_BIN%. & exit /b 1
node "%TRACKER_BIN%" status
node "%TRACKER_BIN%" sync
if "%DO_HOOKS%"=="1" goto :install_hooks
call :ask_yes_no "Opt in to installing tool hooks (tokentracker init --hooks)" ANS
if "%ANS%"=="Y" goto :install_hooks
echo Skipping hooks. This fork still reads local logs during sync and serve startup.
exit /b 0

:install_hooks
echo Running tokentracker init --hooks...
node "%TRACKER_BIN%" init --hooks
exit /b 0

:save_secret_env
set "TT_ENV_NAME=%~1"
pwsh -NoProfile -ExecutionPolicy Bypass -Command "$s = Read-Host -Prompt ('Enter ' + $env:TT_ENV_NAME + ' (leave blank to skip)') -AsSecureString; if ($s.Length -gt 0) { $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); try { $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b); [Environment]::SetEnvironmentVariable($env:TT_ENV_NAME, $plain, 'User'); Write-Host ('Saved ' + $env:TT_ENV_NAME + ' to Windows User environment (restart terminals/apps to pick it up).') } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) } } else { Write-Host 'Skipped.' }"
set "TT_ENV_NAME="
exit /b 0

:ask_yes_no
set "PROMPT_TEXT=%~1"
set "REPLY="
set /p "REPLY=%PROMPT_TEXT% [y/N]: "
if /I "%REPLY%"=="Y" set "%~2=Y" & exit /b 0
if /I "%REPLY%"=="YES" set "%~2=Y" & exit /b 0
set "%~2=N"
exit /b 0

:refresh_path
for /f "usebackq delims=" %%P in (`pwsh -NoProfile -ExecutionPolicy Bypass -Command "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"`) do set "PATH=%%P"
exit /b 0

:done_ok
popd >nul 2>&1
echo.
echo Setup complete. Restart open terminals and TokenTracker so any new User env vars take effect.
if "%NO_PAUSE%"=="0" if not defined CI pause
exit /b 0

:fail
popd >nul 2>&1
:fail_nopop
echo.
echo Setup failed.
if "%NO_PAUSE%"=="0" if not defined CI pause
exit /b 1
