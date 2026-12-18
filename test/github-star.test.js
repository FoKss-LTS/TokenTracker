"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const githubStar = require("../src/lib/github-star");
const { DEFAULT_GITHUB_REPO, githubRepoUrl, createGithubStarService } = githubStar;
const { createLocalApiHandler } = require("../src/lib/local-api");

function mockResponse(status, body = null) {
  return {
    status,
    ok: status >= 200 && status < 300,
    async json() {
      return body;
    },
  };
}

function createMockRes() {
  let statusCode = 200;
  let headers = {};
  let body = "";
  return {
    writeHead(code, nextHeaders = {}) {
      statusCode = code;
      headers = nextHeaders;
    },
    end(chunk = "") {
      body += chunk;
    },
    status() {
      return statusCode;
    },
    headers() {
      return headers;
    },
    json() {
      return JSON.parse(body);
    },
  };
}

test("github-star exposes no GitHub token helpers", () => {
  assert.equal(githubStar.resolveGithubToken, undefined);
  assert.equal(githubStar.resolveGhBinary, undefined);
});

test("createGithubStarService reads the public star count anonymously and caches it", async () => {
  const saved = { GH_TOKEN: process.env.GH_TOKEN, GITHUB_TOKEN: process.env.GITHUB_TOKEN };
  process.env.GH_TOKEN = "env-token-must-not-leak";
  process.env.GITHUB_TOKEN = "env-token-must-not-leak";
  try {
    const urls = [];
    let currentTime = 1_000;
    const service = createGithubStarService({
      now: () => currentTime,
      cacheTtlMs: 60_000,
      fetchImpl: async (url, init) => {
        urls.push(url);
        assert.equal(init.method, "GET");
        assert.equal(init.headers.Authorization, undefined);
        return mockResponse(200, { stargazers_count: 512 });
      },
    });

    const first = await service.getStatus();
    assert.deepEqual(first, {
      repo: DEFAULT_GITHUB_REPO,
      starred: false,
      count: 512,
      canStar: false,
    });
    assert.deepEqual(urls, [`https://api.github.com/repos/${DEFAULT_GITHUB_REPO}`]);

    currentTime += 10_000;
    assert.deepEqual(await service.getStatus(), first);
    assert.equal(urls.length, 1);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("createGithubStarService never stars through the API and returns the browser fallback", async () => {
  let fetchCalls = 0;
  const service = createGithubStarService({
    fetchImpl: async () => {
      fetchCalls += 1;
      return mockResponse(200, { stargazers_count: 900 });
    },
  });
  await service.getStatus();
  fetchCalls = 0;

  const result = await service.starRepo();
  assert.deepEqual(result, {
    ok: false,
    repo: DEFAULT_GITHUB_REPO,
    starred: false,
    count: 900,
    reason: "no_auth",
    fallbackUrl: githubRepoUrl(),
  });
  assert.equal(fetchCalls, 0);
});

test("createGithubStarService keeps the abort timeout active while reading the JSON body", async () => {
  const service = createGithubStarService({
    timeoutMs: 30,
    fetchImpl: async (_url, init) => ({
      status: 200,
      ok: true,
      json() {
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () => reject(new Error("aborted")));
        });
      },
    }),
  });

  const status = await service.getStatus();
  assert.equal(status.count, null);
});

test("local API /api/github-star enforces loopback origin and local auth token", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "tokentracker-github-star-api-"));
  try {
    let starCalled = 0;
    const fakeService = {
      async getStatus() {
        return { repo: DEFAULT_GITHUB_REPO, starred: false, count: 42, canStar: false };
      },
      async starRepo() {
        starCalled += 1;
        return { ok: false, repo: DEFAULT_GITHUB_REPO, starred: false, count: 42, reason: "no_auth" };
      },
    };

    const handler = createLocalApiHandler({
      queuePath: path.join(tmpDir, "queue.jsonl"),
      trackerDataDir: tmpDir,
      localHosts: ["tracker.test"],
      githubStarService: fakeService,
    });

    const evilGetRes = createMockRes();
    await handler(
      { method: "GET", headers: { origin: "https://evil.example" } },
      evilGetRes,
      new URL("http://127.0.0.1:7680/api/github-star"),
    );
    assert.equal(evilGetRes.status(), 403);

    const getRes = createMockRes();
    await handler(
      { method: "GET", headers: { origin: "http://127.0.0.1:7680" } },
      getRes,
      new URL("http://127.0.0.1:7680/api/github-star"),
    );
    assert.equal(getRes.status(), 200);
    assert.equal(getRes.json().count, 42);

    const alias = createMockRes();
    await handler(
      { method: "GET", headers: { host: "tracker.test:7680", referer: "http://tracker.test:7680/dashboard" } },
      alias,
      new URL("http://tracker.test:7680/api/github-star"),
    );
    assert.equal(alias.status(), 200);

    const unauthPostRes = createMockRes();
    await handler(
      { method: "POST", headers: { origin: "http://127.0.0.1:7680" } },
      unauthPostRes,
      new URL("http://127.0.0.1:7680/api/github-star"),
    );
    assert.equal(unauthPostRes.status(), 401);
    assert.equal(starCalled, 0);

    const deleteRes = createMockRes();
    await handler(
      { method: "DELETE", headers: { origin: "http://127.0.0.1:7680" } },
      deleteRes,
      new URL("http://127.0.0.1:7680/api/github-star"),
    );
    assert.equal(deleteRes.status(), 405);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
