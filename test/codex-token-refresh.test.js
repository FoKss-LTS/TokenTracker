const assert = require("node:assert/strict");
const { describe, it } = require("node:test");

const codexTokenModule = require("../src/lib/codex-token-refresh");
const { parseJwtExpirationMs } = codexTokenModule;

function jwtWithPayload(payload) {
  return `header.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.signature`;
}

describe("parseJwtExpirationMs", () => {
  it("returns the exp claim in milliseconds", () => {
    assert.equal(parseJwtExpirationMs(jwtWithPayload({ exp: 1_800_000_000 })), 1_800_000_000_000);
  });

  it("returns null for opaque, malformed, or exp-less tokens", () => {
    assert.equal(parseJwtExpirationMs(null), null);
    assert.equal(parseJwtExpirationMs(""), null);
    assert.equal(parseJwtExpirationMs("opaque-token"), null);
    assert.equal(parseJwtExpirationMs("header.!!!.signature"), null);
    assert.equal(parseJwtExpirationMs(jwtWithPayload({ sub: "user" })), null);
  });
});

describe("Codex credentials stay read-only", () => {
  it("exposes no token refresh or auth.json writer", () => {
    assert.equal(codexTokenModule.refreshCodexTokens, undefined);
    assert.equal(codexTokenModule.persistRefreshedAuth, undefined);
  });
});
