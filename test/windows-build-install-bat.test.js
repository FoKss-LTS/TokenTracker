const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const batPath = path.join(__dirname, "..", "build-and-install-win.bat");
const bundleScriptPath = path.join(
  __dirname,
  "..",
  "TokenTrackerWin",
  "scripts",
  "bundle-node.ps1"
);

test("build-and-install-win.bat uses CRLF line endings", () => {
  const raw = fs.readFileSync(batPath, "utf8");
  assert.ok(raw.includes("\r\n"), "expected CRLF line endings");
  assert.equal(raw.replace(/\r\n/g, "").includes("\n"), false, "found bare LF line ending");
});

test("build-and-install-win.bat invokes npm via call", () => {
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

test("build-and-install-win.bat follows the Windows build and per-user install contract", () => {
  const content = fs.readFileSync(batPath, "utf8");
  assert.match(content, /^@echo off\r\n/m);
  assert.match(content, /set "TOKENTRACKER_BUILD_PET=1"/);
  assert.match(content, /TokenTrackerWin\\scripts\\bundle-node\.ps1/);
  assert.match(content, /dotnet publish .* -c Release -r win-x64 --self-contained true/);
  assert.match(content, /TokenTrackerWin\\installer\\TokenTracker\.iss/);
  assert.match(content, /%LOCALAPPDATA%\\Programs\\TokenTracker/);
  for (const required of [
    "TokenTracker.exe",
    "EmbeddedServer\\node.exe",
    "EmbeddedServer\\tokentracker\\bin\\tracker.js",
    "EmbeddedServer\\tokentracker\\dashboard\\dist\\index.html",
    "EmbeddedServer\\tokentracker\\dashboard\\dist\\quota.html",
  ]) {
    assert.ok(content.includes(required), `missing required check for ${required}`);
  }
  const robocopyCount = (content.match(/^robocopy\b/gim) || []).length;
  const errorlevel8Count = (content.match(/^if errorlevel 8\b/gim) || []).length;
  assert.ok(robocopyCount >= 2, "expected robocopy for staging and direct install");
  assert.equal(errorlevel8Count, robocopyCount, "every robocopy must check if errorlevel 8");
});

test("build-and-install-win.bat requires pwsh and .NET 11+ and checks dotnet publish exit code", () => {
  const content = fs.readFileSync(batPath, "utf8");
  assert.match(content, /where pwsh >nul 2>&1/);
  assert.match(content, /ERROR: \.NET 11 SDK or newer is required/);
  assert.match(content, /if not "%ERRORLEVEL%"=="0" echo ERROR: dotnet publish failed\./);
  assert.doesNotMatch(content, /where powershell >nul 2>&1/);
  const invocations = content.match(/pwsh -NoProfile -ExecutionPolicy Bypass/g) || [];
  assert.equal(invocations.length, 3, "expected all 3 PowerShell invocations to use pwsh");
  assert.equal(
    /powershell\s+-NoProfile/i.test(content),
    false,
    "should not invoke Windows PowerShell 5.1"
  );
});

test("bundle-node.ps1 requires PowerShell 7+", () => {
  const content = fs.readFileSync(bundleScriptPath, "utf8");
  assert.match(content, /^#Requires -Version 7\.0$/m);
  assert.doesNotMatch(content, /powershell -ExecutionPolicy Bypass/);
});

test(
  "pwsh resolves Get-FileHash cleanly",
  { skip: process.platform !== "win32" },
  () => {
    const result = spawnSync(
      "pwsh",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        `(Get-FileHash -Path '${batPath}' -Algorithm SHA256).Hash`,
      ],
      { encoding: "utf8" }
    );
    assert.equal(result.status, 0, `pwsh Get-FileHash failed: ${result.stderr}`);
    assert.match(result.stdout.trim(), /^[0-9A-F]{64}$/);
  }
);
