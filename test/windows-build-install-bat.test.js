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

test("build-and-install-win.bat prefers pwsh and clears PSModulePath on Windows PowerShell fallback", () => {
  const content = fs.readFileSync(batPath, "utf8");
  assert.match(content, /where pwsh >nul 2>&1/);
  assert.match(content, /if not errorlevel 1 set "PS_EXE=pwsh"/);
  assert.match(content, /if \/I "%PS_EXE%"=="powershell" set "PSModulePath="/);
  const invocations = content.match(/%PS_EXE% -NoProfile -ExecutionPolicy Bypass/g) || [];
  assert.equal(invocations.length, 3, "expected all 3 PowerShell invocations to use %PS_EXE%");
  assert.equal(
    /^\s*powershell\s+-NoProfile/im.test(content),
    false,
    "should not hardcode powershell -NoProfile invocations"
  );
});

test("bundle-node.ps1 guards PSModulePath for Windows PowerShell 5.1", () => {
  const content = fs.readFileSync(bundleScriptPath, "utf8");
  assert.match(
    content,
    /if \(\$PSVersionTable\.PSEdition -eq 'Desktop'\)\s*\{\s*\$env:PSModulePath = "\$PSHOME\\Modules;\$env:PSModulePath"\s*\}/
  );
});

test(
  "Windows PowerShell 5.1 resolves Get-FileHash with PSModulePath guard or cleared PSModulePath",
  { skip: process.platform !== "win32" },
  () => {
    const pwshModuleDir = "C:\\Program Files\\PowerShell\\7\\Modules";
    const ps51ModuleDir = "C:\\WINDOWS\\system32\\WindowsPowerShell\\v1.0\\Modules";
    const pollutedEnv = {
      ...process.env,
      PSModulePath: `${pwshModuleDir};${ps51ModuleDir}`,
    };

    const guarded = spawnSync(
      "powershell",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        `if ($PSVersionTable.PSEdition -eq 'Desktop') { $env:PSModulePath = "$PSHOME\\Modules;$env:PSModulePath" }; (Get-FileHash -Path '${batPath}' -Algorithm SHA256).Hash`,
      ],
      { env: pollutedEnv, encoding: "utf8" }
    );
    assert.equal(guarded.status, 0, `guarded powershell failed: ${guarded.stderr}`);
    const guardedHash = guarded.stdout.trim();
    assert.match(guardedHash, /^[0-9A-F]{64}$/);

    const clearedEnv = { ...pollutedEnv };
    delete clearedEnv.PSModulePath;
    const cleared = spawnSync(
      "powershell",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        `(Get-FileHash -Path '${batPath}' -Algorithm SHA256).Hash`,
      ],
      { env: clearedEnv, encoding: "utf8" }
    );
    assert.equal(cleared.status, 0, `cleared PSModulePath powershell failed: ${cleared.stderr}`);
    assert.equal(cleared.stdout.trim(), guardedHash);
  }
);
