const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");

const repoRoot = path.join(__dirname, "..");

function read(relPath) {
  return fs.readFileSync(path.join(repoRoot, relPath), "utf8");
}

test("Windows host passes the local access key to the server, its HTTP clients and every WebView", () => {
  const localAuth = read("TokenTrackerWin/LocalAuth.cs");
  assert.match(localAuth, /EnvironmentVariable = "TOKENTRACKER_LOCAL_AUTH_TOKEN"/);
  assert.match(localAuth, /HeaderName = "x-tokentracker-local-auth"/);
  assert.match(localAuth, /CookieName = "tokentracker_local_auth"/);
  assert.match(localAuth, /RandomNumberGenerator\.GetBytes\(32\)/);
  assert.match(localAuth, /cookie\.IsHttpOnly = true/);

  const serverManager = read("TokenTrackerWin/ServerManager.cs");
  assert.match(serverManager, /if \(isServe\)\s*psi\.Environment\[LocalAuth\.EnvironmentVariable\] = LocalAuth\.Token;/);
  assert.match(serverManager, /HttpClient Http = LocalAuth\.CreateLoopbackClient\(/);
  assert.match(serverManager, /HttpClient LocalSyncHttp = LocalAuth\.CreateLoopbackClient\(/);
  assert.doesNotMatch(serverManager, /new\(new HttpClientHandler/);

  const poller = read("TokenTrackerWin/UsagePoller.cs");
  assert.match(poller, /HttpClient Http = LocalAuth\.CreateLoopbackClient\(/);

  for (const file of ["DashboardWindow.cs", "PetWindow.cs", "QuotaWidgetWindow.cs"]) {
    const source = read(`TokenTrackerWin/${file}`);
    const navigations = source.match(/\.Navigate\(_server\.BaseUrl/g) || [];
    const cookies = source.match(/LocalAuth\.ApplyCookie\(/g) || [];
    assert.ok(navigations.length > 0, `${file} navigates to the local server`);
    assert.equal(cookies.length, navigations.length, `${file} sets the access cookie before each navigation`);
  }
});

test("server CLI strips the access key from its environment and validates its shape", () => {
  const { resolveLocalAuth } = require("../src/commands/serve");
  const token = "a".repeat(64);

  const env = { TOKENTRACKER_LOCAL_AUTH_TOKEN: token, TOKENTRACKER_APP_SHELL: "windows" };
  assert.deepEqual(resolveLocalAuth(env), { token, required: true });
  assert.equal("TOKENTRACKER_LOCAL_AUTH_TOKEN" in env, false);

  const generated = resolveLocalAuth({ TOKENTRACKER_LOCAL_AUTH_TOKEN: "short" });
  assert.match(generated.token, /^[0-9a-f]{64}$/);
  assert.equal(generated.required, true);

  assert.equal(resolveLocalAuth({ TOKENTRACKER_APP_SHELL: "macos" }).required, false);
  assert.equal(resolveLocalAuth({ TOKENTRACKER_APP_SHELL: "linux" }).required, false);
});

test("the access key is not printed when a desktop host supplied it", async (t) => {
  const cp = require("node:child_process");
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "tt-key-log-"));
  const token = "b".repeat(64);
  const child = cp.spawn(process.execPath, [path.join(repoRoot, "bin", "tracker.js"), "serve", "--no-sync", "--no-open"], {
    env: { ...process.env, HOME: home, USERPROFILE: home, TOKENTRACKER_LOCAL_AUTH_TOKEN: token, TOKENTRACKER_APP_SHELL: "windows" },
  });
  t.after(async () => {
    if (child.exitCode === null) { child.kill(); await new Promise((resolve) => child.once("exit", resolve)); }
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  });
  let output = "";
  await new Promise((resolve, reject) => {
    const read = (chunk) => { output += chunk; if (output.includes("Press Ctrl+C")) resolve(); };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.once("exit", (code) => reject(new Error(`serve exited with ${code}: ${output}`)));
  });
  assert.match(output, /dashboard running at/);
  assert.equal(output.includes(token), false);
});

test("the dashboard page loads no images from other sites", () => {
  assert.doesNotMatch(read("dashboard/index.html"), /<img[^>]+src="https?:/);
});

test("access-link redirect only follows same-origin paths", () => {
  const { safeRedirectPath } = require("../src/commands/serve");
  assert.equal(safeRedirectPath("/dashboard?x=1"), "/dashboard?x=1");
  assert.equal(safeRedirectPath("//evil.example/"), "/");
  assert.equal(safeRedirectPath("https://evil.example/"), "/");
  assert.equal(safeRedirectPath("/\\evil.example"), "/");
  assert.equal(safeRedirectPath("/a\nb"), "/");
  assert.equal(safeRedirectPath(null), "/");
});
