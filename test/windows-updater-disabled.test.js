const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const tray = fs.readFileSync(
  path.join(__dirname, "..", "TokenTrackerWin", "TrayApplicationContext.cs"),
  "utf8",
);

test("Windows tray app never checks for or installs upstream releases", () => {
  assert.match(tray, /private static readonly bool UpdatesSupported = false;/);
  assert.match(tray, /if \(UpdatesSupported\) _menu\.Items\.Add\(_checkUpdatesItem\);/);
  assert.match(
    tray,
    /if \(UpdatesSupported\)\s*\{\s*_ = Task\.Run\(\(\) => _updateChecker\.CheckAsync\(silent: true\)\);[\s\S]*?_updateCheckTimer\.Start\(\);\s*\}/,
  );
  assert.equal((tray.match(/_updateChecker\.CheckAsync\(/g) || []).length, 3, "only the gated launch/timer checks and the gated manual check remain");
  assert.match(tray, /private void OnCheckUpdatesClicked\(\)\s*\{\s*if \(!UpdatesSupported\) return;/);
  assert.match(tray, /if \(!UpdatesSupported \|\| _confirmingUpdate/);
  assert.match(tray, /case "autoUpdateEnabled" when value is bool enabled && UpdatesSupported:/);
  assert.match(tray, /updatesSupported = UpdatesSupported,/);
});
