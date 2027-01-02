const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const batPath = path.join(__dirname, "..", "setup-cli-accounts-win.bat");

test("setup-cli-accounts-win.bat uses CRLF line endings", () => {
  const raw = fs.readFileSync(batPath, "utf8");
  assert.ok(raw.includes("\r\n"), "expected CRLF line endings");
  assert.equal(raw.replace(/\r\n/g, "").includes("\n"), false, "found bare LF line ending");
});

test("setup-cli-accounts-win.bat invokes npm via call", () => {
  const lines = fs.readFileSync(batPath, "utf8").split("\r\n");
  for (const [index, line] of lines.entries()) {
    const trimmed = line.trim();
    if (!trimmed || /^rem\b/i.test(trimmed) || /^echo\b/i.test(trimmed) || /^where\b/i.test(trimmed)) {
      continue;
    }
    if (/(^|[&|(]\s*)npm(\.cmd)?\s+/i.test(trimmed)) {
      assert.match(trimmed, /\bcall\s+npm\s+/i, `line ${index + 1} invokes npm without call: ${trimmed}`);
    }
  }
});

test("setup-cli-accounts-win.bat covers required CLIs, consoles, masked secrets, and opt-in hooks", () => {
  const content = fs.readFileSync(batPath, "utf8");
  assert.match(content, /^@echo off\r\n/m);
  for (const required of [
    "@anthropic-ai/claude-code",
    "@google/gemini-cli",
    "Google.CloudSDK",
    "@openai/codex",
    "GitHub.cli",
    "https://console.anthropic.com",
    "https://console.cloud.google.com",
    "https://aistudio.google.com/apikey",
    "Read-Host",
    "-AsSecureString",
    "PtrToStringBSTR($b)",
    "[Environment]::SetEnvironmentVariable($env:TT_ENV_NAME, $plain, 'User')",
    "init --hooks",
    "--hooks",
  ]) {
    assert.ok(content.includes(required), `missing required entry: ${required}`);
  }
  assert.match(content, /node "%TRACKER_BIN%" status/);
  assert.match(content, /node "%TRACKER_BIN%" sync/);
  assert.match(content, /if "%DO_HOOKS%"=="1" goto :install_hooks/);
  assert.match(content, /if "%DO_STATUS%"=="1" \(call :setup_tracker \|\| goto :fail\)/);
});

test("setup-cli-accounts-win.bat requires pwsh", () => {
  const content = fs.readFileSync(batPath, "utf8");
  assert.match(content, /where pwsh >nul 2>&1/);
  assert.doesNotMatch(content, /where powershell >nul 2>&1/);
  const invocations = content.match(/pwsh -NoProfile -ExecutionPolicy Bypass/g) || [];
  assert.equal(invocations.length, 3, "expected all 3 PowerShell invocations to use pwsh");
  assert.equal(
    /powershell\s+-NoProfile/i.test(content),
    false,
    "should not invoke Windows PowerShell 5.1"
  );
});
