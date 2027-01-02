# Privacy Policy

_Updated December 13, 2026 · Applies to the `tokentracker-cli` npm package, the macOS app, the Windows app, the Linux app, and [www.tokentracker.cc](https://www.tokentracker.cc)._

TokenTracker reads the local logs that AI coding tools already write to your disk, and turns them into token counts and cost estimates. It is local-first: the dashboard, the parsers and the database all run on your machine.

For the iPhone app and its Home Screen widgets, see the [iPhone privacy policy](https://www.tokentracker.cc/iphone-privacy.html) and [support and account deletion instructions](https://www.tokentracker.cc/iphone-support.html).

This document lists **every** network request the software can make, what each one sends, and how to switch it off. If you find a request that is not listed here, that is a bug — please [open an issue](https://github.com/xiufengsun/TokenTracker/issues).

### Changes in this fork

This hardened fork differs from upstream TokenTracker in these ways:

- **Telemetry is off** unless you set `TOKENTRACKER_TELEMETRY=1` (see §3.1).
- **No hooks are written into your AI tools** unless you run `tokentracker init --hooks`. Plain `init`, `serve` and the desktop apps only read files the tools already produce. Without hooks, new usage from Claude Code, Codex, Gemini and other hook-based tools appears at the next sync: `tokentracker sync`, `serve` startup, or the Windows app's once-a-minute local scan.
- **Provider login files are read-only.** TokenTracker never refreshes or rewrites the credentials of Codex, Grok, Kimi or any other tool. When a stored login has expired, the quota card asks you to open that tool so it can renew its own login. Gemini's short-lived access token is refreshed in memory only and never saved.
- **No GitHub token is used.** The star counter makes an anonymous request; the Star button opens GitHub in your browser.
- **Skill downloads are off.** The Skills tab manages skills already on disk. Browsing the remote catalog, installing, updating or adding a GitHub repo returns an error and makes no network request.
- **Your computer's hostname is never sent.** Cloud device registration uses a generic label ("Windows computer", "Mac", "Linux computer"), and CLI sign-in reports only OS and CPU architecture.
- **No platform (CLI, web dashboard, Windows, or macOS) checks for or installs updates from upstream.** Upstream releases would replace this fork's changes. Update only by manually merging upstream and rebuilding.
- **Model pricing refreshes only when you click Check pricing.** Automatic startup and background fetches are off; TokenTracker uses bundled curated overrides and the bundled LiteLLM seed snapshot (plus any existing local cache) until you manually click **Check pricing** in Settings → Local data.
- **Release notes are offline-only.** The "Recent updates" modal shows bundled offline summaries (plus any existing local cache) and never fetches `api.github.com/repos/xiufengsun/TokenTracker/releases` or `/compare`.
- **The local dashboard server requires an access key** on every API route and page (see §3.4). The key is not printed when a desktop app supplied it, because that app logs the server's output.
- **Opening the dashboard contacts no directory or advertising sites.** Upstream's page loads about 18 "listed on" badge images; they are removed here.
- **Signed out, the dashboard does not contact the TokenTracker cloud on its own.** Upstream preloads the leaderboard, prewarms Reset Radar on startup, and tries to restore a session on every open. Here those happen only when you open the leaderboard, Reset Radar, or a Cloud page, or sign in.

---

## 1. What never leaves your machine

TokenTracker's parsers extract numbers and timestamps only. TRAE Work CN is a narrow exception to the local-only source model, and it is off by default: only when you explicitly set `TOKENTRACKER_TRAE_CN_USAGE=1`, during an eligible non-background sync, when local TRAE Work CN auth exists, does TokenTracker transmit the existing sign-in authorization from the locally signed-in app to TRAE's internal API for a read-only usage request. Without that variable nothing is ever sent. It is not an unconditional or default generic network request. That authorization is never persisted or logged.

**Never retained as usage data or uploaded to TokenTracker:**

- **Prompts, responses, and conversation bodies** — TokenTracker may parse local tool files containing conversation records to extract usage metrics, but prompt and response texts are never persisted, collected, or transmitted
- **File contents** from your projects
- **Commit messages and diffs** — Git attribution runs `git log` locally, uses the subject line only to detect reverts, and keeps nothing
- **API keys, cookies, and session tokens** belonging to your AI providers are never persisted, logged or rewritten by TokenTracker

**Recorded locally, never uploaded:**

- **File paths, project names, and repository names.** The Projects view needs to know which repo a session belonged to, so `project.queue.jsonl` stores a project key and git remote URL, and `session.queue.jsonl` stores each session's working directory. Both files stay on your machine — they are excluded from cloud sync (see §4) and the Projects view is computed entirely locally. Set `TOKENTRACKER_DISABLE_GIT_ATTRIBUTION=1` to stop deriving them at all.

You can verify this in [`src/lib/rollout.js`](../src/lib/rollout.js): every `parse*Incremental` function emits only the queue row shapes described below.

---

## 2. What is stored locally

Everything lives under `~/.tokentracker/` (`%USERPROFILE%\.tokentracker\` on Windows):

| Path | Contents |
|---|---|
| `tracker/queue.jsonl` | Append-only hourly buckets: source, model, token counts, timestamp |
| `tracker/project.queue.jsonl` | The same hourly buckets, split per project: git remote URL and `owner/repo` key. Never uploaded |
| `tracker/session.queue.jsonl` | Per-session token totals and timing for the Sessions view, plus each session's working directory. Never uploaded |
| `tracker/cursors.json` | Read offsets so parsing stays incremental |
| `tracker/config.json` | Your preferences |
| `tracker/*-usage-limits-cache.json` | Last successful quota reading per provider, so a timeout shows stale bars instead of an error |
| `pets/`, `skills/`, `cache/` | Desktop pet assets, skill index, misc caches |

To erase everything TokenTracker knows about you, delete that directory. `tokentracker uninstall` additionally removes the hooks it installed into your AI tools.

---

## 3. Network requests

### 3.1 Enabled by default

| Request | Destination | What is sent | Frequency |
|---|---|---|---|
| **Anonymous heartbeat** | `api.tokentracker.cc` | A one-way hash of the machine id, plus the app version, OS platform, and app shell (`cli` / `macos` / `windows` / `linux`) as separate plain fields. Nothing else. | At most once per day |
| **Dashboard analytics** | `us.i.posthog.com` (PostHog) | Pageviews and explicitly instrumented feature events, plus which shell you use. Autocapture and session recording are **off**; browser Do-Not-Track is respected. | While the dashboard is open |
| **Error reporting** | `*.ingest.sentry.io` (Sentry) | Crash/exception events from the dashboard and (when enabled) the Node CLI/EmbeddedServer: stack traces, release, environment, and shell tag. **Off unless a DSN is configured.** Session Replay and performance tracing are off. Common secret patterns (tokens, Authorization headers, JWTs) are scrubbed before send; console breadcrumbs are dropped. On the hosted dashboard, browser Do-Not-Track / Global Privacy Control is respected (same idea as PostHog). | On uncaught errors only |
| **Provider quota reads** | The provider's own API (`api.anthropic.com`, `chatgpt.com`, `cursor.com`, `api.github.com`, `api.kimi.com`, `api.z.ai`, `qoder.com`, `qoder.com.cn`, `openapi.qoder.sh`, `openapi.qoder.com.cn`, `cloudcode-pa.googleapis.com`, …) | Whatever that provider's own endpoint requires, authenticated with the credentials **that provider already stored on your machine**. Your computer contacts the provider directly. The raw response stays on the device. Section 4 describes which quota fields can sync separately. If you enable **Use System Certificates** in the macOS app (off by default), the bundled server also trusts eligible certificates from your macOS Keychain; certificate and hostname checks stay enabled, and a trusted inspection proxy can read provider credentials and responses for traffic it intercepts. | During normal desktop quota reads, including manual refreshes |
| **TRAE Work CN usage read** | TRAE's internal API | Transmits the existing sign-in authorization from the locally signed-in TRAE Work CN app to TRAE; reads usage metadata only. TokenTracker never persists or logs the auth token or prompt/response content. | Off unless you set `TOKENTRACKER_TRAE_CN_USAGE=1`; then during eligible non-background sync when local TRAE Work CN auth exists |
| **GitHub star count** | `api.github.com` | Nothing but the request itself (public repo metadata). No GitHub token is attached, even if `GH_TOKEN`, `GITHUB_TOKEN` or a `gh` login exists | On dashboard load |
| **Update check** | `api.github.com` | Nothing but the request itself | Never in this fork (Windows, macOS, and web dashboard) |
| **CLI update check** | `registry.npmjs.org` | Nothing but the request itself. Disabled in this fork | Never in this fork |
| **Pricing data refresh** | `raw.githubusercontent.com` | Nothing but the request itself (public model pricing JSON from BerriAI/litellm) | Off by default in this fork (manual only — see §3.2) |

In this fork the heartbeat, dashboard analytics, and Sentry error reporting are **off by default** and are enabled together by a single opt-in:

```bash
export TOKENTRACKER_TELEMETRY=1        # or "telemetry": true in config.json
```

`TOKENTRACKER_NO_TELEMETRY=1`, `DO_NOT_TRACK=1`, or `"telemetry": false` in `~/.tokentracker/tracker/config.json` override the opt-in. On localhost and inside the desktop apps, the dashboard asks the local server for this preference before initialising analytics — and if the answer cannot be confirmed, analytics stays **off** (fail-closed).

Audit: [`src/lib/telemetry.js`](../src/lib/telemetry.js), [`dashboard/src/lib/analytics.js`](../dashboard/src/lib/analytics.js), [`src/lib/sentry.js`](../src/lib/sentry.js), [`dashboard/src/lib/sentry.js`](../dashboard/src/lib/sentry.js), [`src/lib/pricing/litellm-fetcher.js`](../src/lib/pricing/litellm-fetcher.js).

### 3.2 Only after you opt in or click something

| Request | Destination | What is sent | Trigger |
|---|---|---|---|
| **Devin quota read** | `server.codeium.com` (Devin's official `GetPlanStatus` RPC) | An empty JSON body, authenticated with the Devin CLI session token already stored on your machine. The token is never persisted or logged by TokenTracker. | Off by default — only while the Devin provider switch in Settings → Usage & Limits → Providers is on, and only on a locally authenticated request |
| **Cloud sync / leaderboard** | `api.tokentracker.cc` or your configured instance | Usage buckets and separate private quota snapshots (see §4) | Cloud sync enabled on a signed-in, authorized device. Quota updates follow regular desktop reads. |
| **Annual recap links** | `api.tokentracker.cc` | A snapshot of the selected year's usage and badge | You choose to create or update a link while signed in to the official service. |
| **Annual recap analytics** | `api.tokentracker.cc` and PostHog | Anonymous counts by action, entry point and platform. No account, share URL, usage data or GitHub identity. | When analytics is enabled. The public viewer sends explicit events only, without the pageview SDK. |
| **Cloud billing** | TokenTracker backend | Signed-in account, plan, provider, order reference, and requests to read membership or payment history | Choosing trial, checkout, or account billing after launch |
| **Payment checkout** | Waffo Pancake hosted checkout | Order and opaque account references, environment, plan and amount/currency to bind payment to membership. You enter your purchase email and payment/billing details in Waffo's interface. No usage buckets or AI provider credentials are sent | Explicitly choosing paid Cloud checkout after launch |
| **Exchange rates** | `open.er-api.com` | Nothing but the request itself | Selecting a non-USD display currency |
| **Desktop pet download** | `codex-pets.net` | The pet id you chose | Importing a pet from a link |
| **IP check page** | `ip.net.coffee`, `claude.ai`, `1.1.1.1` | Your IP address is, by design, what these endpoints observe — that page exists to tell you how providers see your network | Opening the IP Check page |
| **Service status page** | Provider status pages (`status.claude.com`, `status.openai.com`, `status.cursor.com`, …) | Nothing but the request itself | Opening the Service Status page |
| **Reset Radar** | `api.tokentracker.cc` (fallback: `resetbeacon.com`, `claude-resets.com`, `antigravity-resets.com`) | Nothing but the request itself (public reset announcements) | Opening the Reset Radar page (startup prewarm is off in this fork) |
| **Share card fonts** | `fonts.googleapis.com` | Standard web-font request; Google can see your IP address | Generating a share image |
| **Pricing data refresh** | `raw.githubusercontent.com` | Nothing but the request itself (public model pricing JSON from BerriAI/litellm) | Clicking **Check pricing** in Settings → Local data |
| **Skills catalog and downloads** | — | Nothing. Disabled in this fork; the Skills tab only manages skills already on disk | — |

### 3.3 Never

- No request contains prompt text, responses, file contents, paths, or project names.
- We operate no ad network, no data broker integration, and no cross-site tracking.
- We do not sell or rent your data. The service providers listed below process the information needed for the features you use, as described in this policy.

### 3.4 The local dashboard server

`tokentracker serve` and the desktop apps run a server on `127.0.0.1` only. Each start creates a random access key. The CLI prints a one-time link (`http://127.0.0.1:<port>/__tokentracker/auth?token=...`) and opens it; the link stores the key in an `HttpOnly` cookie and redirects to the dashboard. The Windows app passes the key to its own server through an environment variable and attaches it to its webviews and HTTP calls. Without the key, every API route and dashboard page answers `401`, so other programs and browser tabs cannot read your usage or change settings. The only open routes are static assets, the OAuth callback page, `/api/runtime-config.js`, and `/api/local-auth`, which returns the server version and gives the key only to callers that already hold it.

A program running as your Windows user can still read the key from the server process's environment. The key protects against other local users, other machines and web pages, not against malware already running under your account. The macOS and Linux apps in this repository were not updated, so the check is off when the server runs inside them.

---

## 4. Cloud account and leaderboard

Local tracking on a computer works without an account. The iPhone app requires an account to read synced information. One active computer can sync daily for free. Access to multiple computers depends on the account’s Cloud plan.

**Sent when signed in:**

- Hourly usage buckets, each containing exactly: `hour_start`, `source`, `model`, `input_tokens`, `output_tokens`, `cached_input_tokens`, `cache_creation_input_tokens`, `reasoning_output_tokens`, `total_tokens`, `conversation_count`
- A machine id at device-registration time, so usage from several computers can be merged into one account without double-counting
- A generic device label ("Windows computer", "Mac", "Linux computer") and, for CLI sign-in, your OS and CPU architecture (for example `win32-x64`). Your hostname is not sent
- **TRAE Work CN only** (when `TOKENTRACKER_TRAE_CN_USAGE=1` is set): per-session token totals, one record per TRAE session, containing exactly `source`, `session_id` (TRAE's own opaque id), `model`, `bucket_start`, `input_tokens`, `output_tokens`, `cached_input_tokens`, `cache_creation_input_tokens`, `reasoning_output_tokens`, `total_tokens` and `snapshot_verified_at`. TRAE reports this usage per account, so the cloud stores it per session to avoid double-counting across computers. No other tool's sessions are uploaded
- The email address and display name from your OAuth provider (GitHub or Google)

**Quota sync.** With Cloud sync on, regular desktop quota reads sync available readings for visible providers, including on computers where sync was already enabled. These reads respect existing provider permissions. Turning on sync does not trigger an extra quota request or start a new polling schedule. To request current readings, open Limits on this computer and refresh. Supported readings include the provider, quota window and duration, percentage used, reset time if available, and capture time. For Codex and ZCode the snapshot also carries the number of unused reset credits and, when the provider reports them, their expiry times (at most 10). The snapshot excludes raw provider responses, provider account IDs, credit IDs and credentials.

Personal Cloud keeps only the latest snapshot per device for your account. Quotas never appear on the leaderboard. Readings older than 24 hours are hidden and may remain stored until replaced. On a self-hosted instance, the operator controls storage and retention.

**Not sent, ever:**

- Prompts, responses, file contents, project or repository names, file paths
- Local session records — `session.queue.jsonl` stays on your machine (the TRAE Work CN records above are the only per-session upload)
- Per-project breakdowns — `project.queue.jsonl` is never uploaded
- Any provider credential

**Public visibility:** your profile appears on the public leaderboard only while `Settings → Account → Public profile` is on. Turning it off removes you from the leaderboard and turns badges into a "private" placeholder.

To request account deletion on iPhone, open Settings, select your account and choose Delete account. For help contact [private support](mailto:rynnsun0509@gmail.com). Local computer data is managed separately.

**Annual recap links.** Anyone with the link can view, download and forward the saved recap without signing in. It includes daily usage, an hourly distribution when available, aggregate token and conversation counts, tool and model names, cache hit ratio, the annual badge and optional community tool statistics. It excludes costs, device details, personal leaderboard position and account information. A distinctive usage pattern or custom model name may still identify you.

Each year has its own link. Updating the snapshot keeps that link working. Open the recap's share menu to revoke it. Revocation and account deletion remove the hosted copy but cannot erase files that others saved. Changing your leaderboard visibility does not revoke a recap link. A private HTML export made directly from your own report may include additional details such as cost estimates.

The browser remembers the first recap invitation or homepage campaign click for seven days. It compares the sign-in account's creation time locally to count a new registration once per attribution window. We count clicks to GitHub separately from changes in the repository's public star count. We do not match users to GitHub stars.

### 4.1 Cloud billing and retention

Billing keeps a minimal ledger linked to the TokenTracker account: plan/provider/environment, order and provider transaction/subscription references, amount/currency, payment and refund status, membership dates, linked original/retry order references, payment-conflict flags, and normalized event IDs/times used to prevent duplicate fulfillment. TokenTracker does not receive or store card numbers, security codes, payment passwords, or AI provider credentials. Contextual Cloud explanations reuse existing account responses. Their per-account/scenario dismissal dates implement a local seven-day cooldown and remain until browser storage is cleared or updated; this adds no analytics events or periodic network requests. Waffo processes checkout, payer, billing and fraud-prevention information under its [privacy policy](https://www.waffo.ai/privacy). Its consumer portal uses the email entered at purchase and requires separate sign-in; TokenTracker does not issue a portal login session. A verified callback and provider reconciliation update our ledger, not the checkout success page. Historical payment records retain their original provider and currency.

Personal Cloud access covers 90 days of hourly usage and 24 months of daily summaries. After a trial, transition or paid term expires, new personal Cloud uploads stop and existing history remains readable/exportable for 30 days. Compressed usage metrics can remain longer to preserve and correct public lifetime statistics. These limits do not imply deletion of the underlying metrics or local files. Final storage and deletion schedules will be disclosed before archival/deletion is activated.

Usage deletion and billing-record retention are different requests. Any transaction records required for accounting, refunds or disputes will follow the applicable retention requirements disclosed at launch. Payment providers may retain records they are legally required to keep; deleting TokenTracker usage cannot promise deletion of those provider records. Deleting usage or signing out does not cancel a recurring Waffo subscription or any historical subscription with another provider. Cancel renewal separately through the billing flow. Final retention terms and a private billing support route must be available before paid checkout launches.

---

## 5. Third parties

| Service | Role | Their policy |
|---|---|---|
| Cloudflare | Official Cloud API, accounts, usage, leaderboard and device quota snapshots | [Cloudflare Privacy Policy](https://www.cloudflare.com/privacypolicy/) |
| InsForge | Legacy account data, older clients and compatibility services during migration | [github.com/InsForge](https://github.com/InsForge) |
| PostHog | Anonymous product analytics | [posthog.com/privacy](https://posthog.com/privacy) |
| Vercel | Hosting for www.tokentracker.cc | [vercel.com/legal/privacy-policy](https://vercel.com/legal/privacy-policy) |
| GitHub | Source hosting, releases, OAuth, star counts, upstream pricing data (`raw.githubusercontent.com`) | [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-privacy-statement) |
| Google | OAuth sign-in, fonts on share cards | [policies.google.com/privacy](https://policies.google.com/privacy) |
| Waffo Pancake | New Cloud checkout, recurring/fixed-term purchases, MoR, consumer bills, payment/refund callbacks | [Waffo Privacy Policy](https://www.waffo.ai/privacy) |
| Paddle (historical compatibility only) | Existing subscription, payment/refund records and notifications; no new purchase route | [Paddle Privacy Policy](https://www.paddle.com/legal/privacy) |
| Direct WeChat Pay (historical compatibility only) | Existing Native payment/refund records and notifications | [WeChat Pay service agreement](https://posts.tenpay.com/posts/cbddf0af6088c4080432b952163ea238.html) |
| Direct Alipay (historical compatibility only) | Existing web/WAP payment/refund records and notifications | [Alipay agreements and privacy policy](https://render.alipay.com/p/c/17qjvbnlkcw0) |

AI providers whose quota endpoints TokenTracker reads (Anthropic, OpenAI, Cursor, GitHub Copilot, Google, Moonshot, Z.ai, Qoder, Devin, …) are governed by their own policies. TokenTracker acts on your behalf with credentials already on your machine; it does not create any new relationship with them. For Qoder Desktop 0.4.x, the limits fallback scans the tails of local `main.log` and `renderer.log` files (at most 8 MiB per file) and extracts only the quota summary fields; no other log content is retained or transmitted, and Electron auth stores, cookies, and tokens are never read.

---

## 6. Turning things off

| Variable | Effect |
|---|---|
| `TOKENTRACKER_TELEMETRY=1` | Opts in to the daily heartbeat, dashboard analytics, and Sentry (all off by default in this fork) |
| `TOKENTRACKER_NO_TELEMETRY=1` | Disables the daily heartbeat **and** dashboard analytics, overriding an opt-in |
| `DO_NOT_TRACK=1` | Same as above (respects the standard) |
| `TOKENTRACKER_DISABLE_GIT_ATTRIBUTION=1` | Stops TokenTracker running `git log` inside your project directories |

Turn off Cloud sync in Settings → Personal → Cloud on this computer to stop new usage and quota uploads. Previously synced data can remain on the server.

---

## 7. Children

TokenTracker is a developer tool and is not directed at children under 13. We do not knowingly collect personal information from children.

## 8. Changes

Material changes to this policy will be noted in the release notes and in the `Last updated` date above. The full history is in [this file's Git log](https://github.com/xiufengsun/TokenTracker/commits/main/docs/PRIVACY.md).

## 9. Contact

For corrections, deletion requests and privacy questions, [contact us privately](mailto:rynnsun0509@gmail.com). Do not post personal details in public issues.
