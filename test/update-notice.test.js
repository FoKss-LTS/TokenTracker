const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { LATEST_URL, STATE_FILE, findUpdate, isNewer, printUpdateNotice, updateCommand } = require("../src/lib/update-notice");

async function setup(t, reply = { ok: true, json: async () => ({ version: "1.6.0" }) }) {
  const trackerDir = await fs.mkdtemp(path.join(os.tmpdir(), "tt-update-"));
  t.after(() => fs.rm(trackerDir, { recursive: true, force: true }));
  const calls = [];
  const fetchImpl = async (...args) => {
    calls.push(args);
    if (reply instanceof Error) throw reply;
    return reply;
  };
  return { calls, options: { trackerDir, fetchImpl, env: {}, version: "1.5.70", nowMs: 1_000_000_000_000 } };
}

test("isNewer compares numeric release versions only", () => {
  assert.equal(isNewer("1.5.100", "1.5.70"), true);
  assert.equal(isNewer("2.0.0", "1.9.9"), true);
  for (const [latest, current] of [["1.5.70", "1.5.70"], ["1.5.9", "1.5.70"], ["1.4.99", "1.5.0"],
    ["2.0.0-beta.1", "1.5.70"], [undefined, "1.5.70"], ["\u001b[31m9.9.9", "1.5.70"]])
    assert.equal(isNewer(latest, current), false, String(latest));
});

test("the suggested command matches the install and always names the latest npx release", () => {
  assert.equal(updateCommand("/home/a/.npm/_npx/1f/node_modules/tokentracker-cli/src/lib"), "npx tokentracker-cli@latest");
  assert.equal(updateCommand("C:\\Users\\a\\AppData\\Local\\npm-cache\\_npx\\1f\\node_modules\\tokentracker-cli\\src\\lib"), "npx tokentracker-cli@latest");
  assert.equal(updateCommand("/opt/homebrew/Cellar/tokentracker/1.5.70/libexec/src/lib"), "brew upgrade tokentracker");
  assert.equal(updateCommand("/usr/local/lib/node_modules/tokentracker-cli/src/lib"), "npm install -g tokentracker-cli@latest");
});

test("never checks npm or writes state even when telemetry is opted in", async (t) => {
  const { calls, options } = await setup(t);
  await fs.writeFile(path.join(options.trackerDir, "config.json"), JSON.stringify({ telemetry: true }));
  const optedIn = { ...options, env: { TOKENTRACKER_TELEMETRY: "1" } };
  assert.equal(await findUpdate(optedIn), null);
  assert.equal(calls.length, 0);
  await assert.rejects(fs.stat(path.join(options.trackerDir, STATE_FILE)));
  assert.equal(LATEST_URL, "https://registry.npmjs.org/tokentracker-cli/latest");
});

test("printUpdateNotice writes nothing even when telemetry is opted in", async (t) => {
  const { calls, options } = await setup(t);
  await fs.writeFile(path.join(options.trackerDir, "config.json"), JSON.stringify({ telemetry: true }));
  let text = "";
  const write = (part) => { text += part; };
  await printUpdateNotice({ ...options, env: { TOKENTRACKER_TELEMETRY: "1" }, write });
  assert.equal(text, "");
  assert.equal(calls.length, 0);
  await assert.rejects(fs.stat(path.join(options.trackerDir, STATE_FILE)));
});
