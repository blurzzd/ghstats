# GHStats — Personal GitHub Statistics Generator & Profile README Studio

**GHStats** is a personal, single-user GitHub analytics dashboard and customizable **Profile README Markdown Generator** built with **Astro**, **React**, **TypeScript**, **Tailwind CSS**, and **Cloudflare Workers + D1**.

It connects directly to the **GitHub GraphQL & REST APIs** to analyze your authenticated GitHub account accurately (never inventing metrics or hardcoding usernames) and transforms your live activity into polished, information-dense GitHub-compatible Markdown ready to paste into your personal profile repository (`[username]/[username]/README.md`).

---

## Features

### 1. Personal GitHub Analytics Dashboard

- **Automatic Account Identification**: Identifies the authenticated owner dynamically via GitHub GraphQL `viewer`.
- **Profile Overview**: Display name, avatar, bio, location, followers/following, account creation date, and public repository count.
- **Contribution & Commit Intelligence**:
  - Clearly distinguishes **GitHub Contributions** (commits, PRs, reviews, issues, repo creations) from raw **Commit Counts**.
  - Rolling **7-day** and **30-day** commit counts, selected-year commits, and all-time commit totals (summed across annual collections without double-counting across repos/forks).
  - Interactive 53-week **GitHub-style Contribution Heatmap** with hover details.
  - **Current Streak**, **Longest Streak**, active days, and busiest day.
  - **Monthly Commits & Contributions** chart, **Multi-Year Activity Trends**, and **Most Active Weekdays** rhythm.
- **Repository & Language Insights**:
  - Full cursor pagination across owned repositories.
  - Tabs for **Most Starred**, **Most Active** (by period commit activity), and **Recently Updated** repositories, plus repository creation trends.
  - Byte-weighted **Programming Language Distribution** (via GitHub Linguist across original repositories — explicitly avoiding lines of code as a productivity metric).
- **Pull Requests, Issues & Recent Activity**:
  - Opened, merged, open, and closed PR counts with merge rate (`N/A` when undefined — never fake `0%`).
  - Opened, closed, and open issue counts with resolution ratio.
  - Live recent activity timeline from GitHub Events API.
- **Dark & Light Modes**: Premium obsidian dark mode by default with full light mode toggle.

### 2. Profile README Markdown Studio (Main Feature)

- **11 Selectable & Reorderable Sections**: Profile overview, General statistics, Contribution graph, Commit statistics, Contribution streak, Programming languages, Top repositories, Pull request statistics, Issue statistics, Activity charts, and Account information.
- **Deep Customization**: Dark/Light Markdown theme, Detailed/Compact layout, 1–12 displayed repositories, selectable contribution year, 5 Shields.io badge styles, optional `<!-- GHSTATS:START -->` / `<!-- GHSTATS:END -->` markers, and self-hosted SVG chart embedding.
- **Self-Hosted GitHub-Compatible SVG Charts**: Served directly from your Cloudflare Worker (`/api/svg/overview.svg`, `heatmap.svg`, `languages.svg`, `streak.svg`, `activity.svg`) with edge caching and zero reliance on third-party stat servers.
- **Two-Panel Live Studio**:
  - **Left**: Syntax-highlighted Markdown source, line numbers, prominent **Copy Markdown** button, **Copy Individual Sections**, **Download README.md**, **Regenerate**, and **Reset**.
  - **Right**: Real-time **GitHub-Flavored Markdown Live Preview** matching GitHub Dark/Light README rendering.

### 3. Safe Profile README Integration (`username/username`)

- Explains the special GitHub profile repository (`[username]/[username]`) workflow.
- Primary workflow is **Copy Markdown** / **Download README.md**.
- Optional **Publish via Pull Request** workflow (Owner Mode only):
  - Reads your existing `[username]/[username]/README.md`.
  - Preserves 100% of your content outside `<!-- GHSTATS:START -->` / `<!-- GHSTATS:END -->`.
  - Displays a line-by-line unified diff and requires explicit confirmation.
  - Opens a **Pull Request** from a dedicated `ghstats/update-readme-*` branch — never commits directly to your default branch.

---

## Architecture & Tech Stack

| Layer                 | Technology                                                                           |
| --------------------- | ------------------------------------------------------------------------------------ |
| Full-Stack Framework  | Astro (`output: 'server'`) + `@astrojs/cloudflare`                                   |
| Interactive UI        | React + TypeScript + Tailwind CSS v4 + Lucide Icons                                  |
| Runtime & Hosting     | Cloudflare Workers + Workers Static Assets                                           |
| Persistence & Caching | Cloudflare D1 (`stats_cache`, `user_preferences`, `readme_publish_log`) + Edge Cache |
| GitHub Integration    | GitHub GraphQL API v4 + REST API v3                                                  |
| Validation & Security | Zod v4 + Web Crypto API (HMAC-SHA256 cookies, constant-time token comparison)        |
| Testing               | Vitest (unit + mocked integration tests)                                             |

### Project Structure

```text
ghstats/
├── src/
│   ├── charts/                 # Heatmap, monthly, yearly, weekday & language charts
│   ├── components/             # AppHeader, OwnerAuthModal
│   ├── features/
│   │   ├── dashboard/          # GHStatsApp shell & DashboardOverview
│   │   ├── markdown-generator/ # Two-panel MarkdownStudio & live preview
│   │   └── github-integration/ # ProfileReadmeSync & diff/PR publisher
│   ├── layouts/                # BaseLayout.astro
│   ├── pages/
│   │   ├── index.astro
│   │   └── api/                # health, stats, session, preferences, svg/*, profile-readme/*
│   ├── services/
│   │   ├── cloudflare/         # Typed Workers runtime bindings helper
│   │   ├── github/             # GraphQL/REST client, Zod schemas, README merge/PR service
│   │   ├── markdown/           # Markdown generator & self-hosted SVG card renderers
│   │   ├── security/           # Web Crypto session auth, timing-safe check, headers
│   │   ├── statistics/         # Pure streak, weekday, language & repo aggregators
│   │   └── storage/            # Cloudflare D1 caching & preference persistence
│   ├── styles/                 # Global theme tokens & GitHub Markdown preview styles
│   └── types/                  # Strict TypeScript domain definitions
├── migrations/                 # Cloudflare D1 SQL migrations
├── scripts/                    # Local GitHub CLI auth sync helper
├── tests/                      # Vitest unit & integration test suites
├── .github/workflows/ci.yml    # GitHub Actions CI pipeline
├── astro.config.mjs
└── wrangler.jsonc
```

---

## Local Development

### Prerequisites

- Node.js 22+
- Authenticated GitHub CLI (`gh auth status`)

### Quick Start

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Sync your existing local GitHub CLI authentication into `.dev.vars` (gitignored)**

   ```bash
   npm run dev:sync-auth
   ```

   > This reads your active `gh` keyring token directly into `.dev.vars` without printing it or committing it to Git.

3. **Apply local Cloudflare D1 migrations**

   ```bash
   npm run db:migrate:local
   ```

4. **Start the local development server**
   ```bash
   npm run dev
   ```

---

## Cloudflare Workers Deployment

GHStats runs completely serverless on **Cloudflare Workers + D1** without requiring your PC or a VPS to stay online.

### 1. Apply D1 migrations remotely

```bash
npm run db:migrate:remote
```

### 2. Configure Cloudflare Worker Secrets

Never put secrets in `wrangler.jsonc`, `.env`, or frontend code. Configure them via Wrangler Secrets:

```bash
# Required: GitHub Personal Access Token (read:user, public_repo; add `repo` for private stats & PR publishing)
npx wrangler secret put GITHUB_TOKEN

# Strongly recommended: Passphrase to unlock Owner Mode (private metrics, force refresh, saving presets, README PRs)
npx wrangler secret put GHSTATS_ACCESS_TOKEN
```

_(Optional)_ If you place GHStats behind **Cloudflare Access**, you can also set `CF_ACCESS_ALLOWED_EMAIL` via Wrangler secret or env var so Cloudflare Access automatically unlocks Owner Mode for your verified email.

### 3. Deploy to Cloudflare Workers

```bash
npm run deploy
```

---

## Security Model

- **Zero Exposed Tokens**: `GITHUB_TOKEN` is stored exclusively as a server-side Cloudflare Secret (or gitignored `.dev.vars` locally) and never sent to the browser, HTML, JS, or generated Markdown.
- **Public-Safe Default**: Unauthenticated requests to `/api/stats` and `/api/svg/*.svg` strictly filter out private repositories, restricted private contributions, and private events.
- **Owner Mode Protection**: Force refresh, private contribution visibility, D1 preset saving, and Profile README PR creation require an HMAC-SHA256 signed `HttpOnly` `Secure` session cookie (verified via Web Crypto constant-time comparison against `GHSTATS_ACCESS_TOKEN`) or Cloudflare Access email authentication.
- **Strict Security Headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and sandboxed SVG CSP headers.

---

## GitHub API Accuracy & Limitations

- **Contributions vs Commits**: GitHub contribution totals include commits to default/`gh-pages` branches, PRs opened, PR reviews, issues opened, and repository creations. GHStats displays both separately.
- **Language Distribution**: Weighted by GitHub Linguist repository bytes across original (non-fork) owned repositories. Lines of code are never used as a productivity metric.
- **Events Window**: GitHub's REST Events API only provides activity from the past 90 days (up to 300 events).
- **Rate Limits**: Responses are cached in Cloudflare D1 (30-minute TTL) and edge caches to minimize GitHub API calls and display live remaining GraphQL quota in the UI.

---

## Scripts & Quality Checks

```bash
npm run format:check  # Prettier check
npm run lint          # ESLint
npm run typecheck     # Astro check + TypeScript strict check
npm test              # Vitest unit & integration suite
npm run build         # Production Cloudflare Workers build
npm run check         # Run all checks end-to-end
```

---

## Git Workflow

After the initial commit to `main`, all subsequent changes must follow a Pull Request workflow:

1. Create a descriptive feature or fix branch (`git checkout -b feat/...`).
2. Implement changes and run `npm run check`.
3. Push the branch and open a Pull Request targeting `main`.
4. Review and approve before merging.
