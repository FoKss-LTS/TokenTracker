const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const batPath = path.join(__dirname, "..", "build-and-install-win.bat");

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
