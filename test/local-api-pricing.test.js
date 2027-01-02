const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { beforeEach, test } = require("node:test");
const pricing = require("../src/lib/pricing");
const { createLocalApiHandler } = require("../src/lib/local-api");

function createRequest({ method = "GET", headers = {}, body } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.headers = headers;
  process.nextTick(() => {
    if (body != null) req.emit("data", Buffer.from(body));
    req.emit("end");
  });
  return req;
}

function createResponse() {
  return {
    statusCode: null,
    headers: null,
    body: Buffer.alloc(0),
    writeHead(statusCode, headers) {
      this.statusCode = statusCode;
      this.headers = headers;
    },
    end(chunk) {
      this.body = chunk ? Buffer.from(chunk) : Buffer.alloc(0);
    },
  };
}

beforeEach((t) => {
  pricing.resetPricingForTests();
  t.after(() => pricing.resetPricingForTests());
});

test("tokentracker-pricing enforces auth/origin, keeps GET offline, and supports manual POST refresh", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tt-pricing-api-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const cachePath = path.join(tmp, "cache", "pricing.json");
  let fetchCalls = 0;
  let shouldFail = false;
  const pricingFetchImpl = async () => {
    fetchCalls += 1;
    if (shouldFail) throw new Error("offline");
    return {
      "api-manual-model": { input_cost_per_token: 3e-6, output_cost_per_token: 9e-6 },
    };
  };

  const token = "a1b2c3d4".repeat(6);
  const handler = createLocalApiHandler({
    queuePath: path.join(tmp, "tracker", "queue.jsonl"),
    requireLocalAuth: true,
    localAuthToken: token,
    pricingCachePath: cachePath,
    pricingFetchImpl,
  });
  const url = new URL("http://127.0.0.1:7680/functions/tokentracker-pricing");

  // Unauthenticated GET and POST are rejected by requireLocalAuth.
  for (const method of ["GET", "POST"]) {
    const res = createResponse();
    await handler(createRequest({ method, headers: { host: "127.0.0.1:7680" } }), res, url);
    assert.equal(res.statusCode, 401, `${method} without auth must return 401`);
  }

  const authHeaders = {
    host: "127.0.0.1:7680",
    origin: "http://127.0.0.1:7680",
    "x-tokentracker-local-auth": token,
  };

  // Cross-site GET and POST are denied.
  const crossGet = createResponse();
  await handler(
    createRequest({ method: "GET", headers: { ...authHeaders, "sec-fetch-site": "cross-site" } }),
    crossGet,
    url,
  );
  assert.equal(crossGet.statusCode, 403);

  const crossPost = createResponse();
  await handler(
    createRequest({ method: "POST", headers: { ...authHeaders, "sec-fetch-site": "cross-site" } }),
    crossPost,
    url,
  );
  assert.equal(crossPost.statusCode, 401);

  // Authenticated GET stays offline and returns metadata.
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("GET /functions/tokentracker-pricing must not hit network");
  };
  try {
    const getRes = createResponse();
    await handler(createRequest({ method: "GET", headers: authHeaders }), getRes, url);
    assert.equal(getRes.statusCode, 200);
    const getBody = JSON.parse(getRes.body.toString("utf8"));
    assert.equal(getBody.ok, true);
    assert.equal(getBody.manual_only, true);
    assert.equal(fetchCalls, 0);
    const revBefore = getBody.revision;

    // Authenticated POST triggers manual refresh and updates pricing revision.
    const postRes = createResponse();
    await handler(createRequest({ method: "POST", headers: authHeaders }), postRes, url);
    assert.equal(postRes.statusCode, 200);
    const postBody = JSON.parse(postRes.body.toString("utf8"));
    assert.equal(postBody.ok, true);
    assert.equal(postBody.source, "upstream");
    assert.equal(fetchCalls, 1);
    assert.ok(postBody.revision > revBefore);
    assert.equal(pricing.getModelPricingInfo("api-manual-model").input, 3);

    // Failed POST returns 502 and preserves existing rates.
    shouldFail = true;
    const failRes = createResponse();
    await handler(createRequest({ method: "POST", headers: authHeaders }), failRes, url);
    assert.equal(failRes.statusCode, 502);
    const failBody = JSON.parse(failRes.body.toString("utf8"));
    assert.equal(failBody.ok, false);
    assert.equal(failBody.code, "pricing_refresh_failed");
    assert.equal(pricing.getModelPricingInfo("api-manual-model").input, 3);
    assert.equal(fetchCalls, 2);

    // Unsupported method returns 405.
    const delRes = createResponse();
    await handler(createRequest({ method: "DELETE", headers: authHeaders }), delRes, url);
    assert.equal(delRes.statusCode, 405);
  } finally {
    globalThis.fetch = realFetch;
  }
});
