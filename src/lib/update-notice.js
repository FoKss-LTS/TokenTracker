const pkg = require("../../package.json");

const LATEST_URL = "https://registry.npmjs.org/tokentracker-cli/latest";
const STATE_FILE = "update-check.json";

function parseVersion(value) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(value || ""));
  return match && match.slice(1).map(Number);
}

function isNewer(latest, current) {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  const i = a.findIndex((n, index) => n !== b[index]);
  return i >= 0 && a[i] > b[i];
}

// A bare `npx tokentracker-cli` keeps running the copy already in the npx
// cache, so the suggested command has to name @latest.
function updateCommand(dir = __dirname) {
  const normalized = dir.replace(/\\/g, "/");
  if (normalized.includes("/Cellar/")) return "brew upgrade tokentracker";
  if (normalized.includes("/_npx/")) return "npx tokentracker-cli@latest";
  return "npm install -g tokentracker-cli@latest";
}

/**
 * Disabled in this fork: checking registry.npmjs.org would nudge users to
 * install upstream tokentracker-cli releases, replacing this fork's security
 * changes. Kept exported as a no-op for caller compatibility.
 */
async function findUpdate() {
  return null;
}

async function printUpdateNotice({ write = (text) => process.stdout.write(text), version = pkg.version, ...options } = {}) {
  const latest = await findUpdate({ version, ...options });
  if (latest) write(`\n  Update available: ${version} -> ${latest}\n  Run: ${updateCommand()}\n\n`);
}

module.exports = { LATEST_URL, STATE_FILE, findUpdate, isNewer, printUpdateNotice, updateCommand };
