"use strict";

// Star count is read anonymously from the public GitHub API. No GitHub token
// (GH_TOKEN, GITHUB_TOKEN or `gh auth token`) is ever read or sent, so the app
// cannot see whether the user starred the repo or star it on their behalf:
// starring always opens the repository page in the browser instead.

const DEFAULT_GITHUB_REPO = "xiufengsun/TokenTracker";
const GITHUB_API_BASE = "https://api.github.com";
const GITHUB_WEB_BASE = "https://github.com";
const GITHUB_FETCH_TIMEOUT_MS = 8000;
const STATUS_CACHE_TTL_MS = 5 * 60 * 1000;

function githubRepoUrl(repo = DEFAULT_GITHUB_REPO) {
  return `${GITHUB_WEB_BASE}/${repo}`;
}

function buildGithubHeaders() {
  return {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "TokenTracker",
  };
}

async function fetchRepoStarCount({
  repo = DEFAULT_GITHUB_REPO,
  fetchImpl = fetch,
  timeoutMs = GITHUB_FETCH_TIMEOUT_MS,
} = {}) {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetchImpl(`${GITHUB_API_BASE}/repos/${repo}`, {
      method: "GET",
      headers: buildGithubHeaders(),
      ...(controller ? { signal: controller.signal } : {}),
    });
    // The abort timer stays armed through the body read so a stalled stream
    // after the headers still obeys the deadline.
    if (!response?.ok) return null;
    const data = await response.json();
    return typeof data?.stargazers_count === "number" ? data.stargazers_count : null;
  } catch (_error) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function createGithubStarService({
  repo = DEFAULT_GITHUB_REPO,
  fetchImpl = fetch,
  now = () => Date.now(),
  cacheTtlMs = STATUS_CACHE_TTL_MS,
  timeoutMs = GITHUB_FETCH_TIMEOUT_MS,
} = {}) {
  let cachedStatus = null;
  let cachedAt = 0;

  async function getStatus({ forceRefresh = false } = {}) {
    const currentTime = now();
    if (!forceRefresh && cachedStatus && currentTime - cachedAt < cacheTtlMs) {
      return { ...cachedStatus };
    }
    const count = await fetchRepoStarCount({ repo, fetchImpl, timeoutMs });
    cachedStatus = { repo, starred: false, count, canStar: false };
    cachedAt = now();
    return { ...cachedStatus };
  }

  async function starRepo() {
    return {
      ok: false,
      repo,
      starred: false,
      count: cachedStatus?.count ?? null,
      reason: "no_auth",
      fallbackUrl: githubRepoUrl(repo),
    };
  }

  function clearCache() {
    cachedStatus = null;
    cachedAt = 0;
  }

  return {
    getStatus,
    starRepo,
    clearCache,
  };
}

module.exports = {
  DEFAULT_GITHUB_REPO,
  githubRepoUrl,
  createGithubStarService,
};
