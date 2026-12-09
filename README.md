# SBS Watch

In-house brand monitoring and AI-visibility tracking, built with Claude Code.

**Team site:** https://sbs-dm.github.io/sbs-watch/

## What's here

| Path | What it is |
|---|---|
| `docs/` | The team site, published with GitHub Pages |
| `docs/index.html` | Briefing (home): brand × channel mentions and share of voice, signals this week, latest about SBS. Computed live from the data files |
| `docs/assets/app.css`, `docs/assets/app.js` | Shared look and navigation for every page: the black sidebar, live item counts and collector health, the Ctrl+K "Jump to" palette, and `?brand=` deep links (for example `youtube.html?brand=Temenos`) |
| `docs/feasibility.html` | Feasibility map: which social-listening features we can build ourselves, which are worth it, and which aren't possible |
| `docs/news.html` | Google News Monitor dashboard: share of voice, daily trend, top publishers and headlines |
| `docs/youtube.html` | YouTube Monitor dashboard: videos and views per brand, share of voice, weekly trend, top channels and videos |
| `docs/reddit.html` | Reddit Monitor: threads per brand, share of voice, top subreddits, regions and thread list |
| `docs/data/news.json` | Collected headlines (headline, publisher, date, link only), updated daily |
| `docs/data/youtube.json` | Collected videos (title, channel, date, link, view/like/comment counts), updated daily |
| `docs/assets/` | Shared styles and scripts, plus downloads such as the PDF version of the feasibility map |
| `collector/` | The Google News, YouTube and Reddit collector scripts, and `brands.json`, which sets the brands, search queries and relevance rules |
| `.github/workflows/collect-news.yml` | The "Collect data" workflow: runs all collectors every day at 05:17 UTC and commits the new data |

## Collectors

### Google News

The collector searches Google News (English and French) for each brand, keeps headlines that name the brand, drops stock-ticker and share-disclosure filler, and merges the results into `docs/data/news.json`. It uses only the Python standard library, so there's nothing to install.

- **Run it locally:** `python collector/collect_news.py`
- **Run it on GitHub:** Actions tab → "Collect data" → "Run workflow"
- **Track a new brand or fix noisy results:** edit `collector/brands.json`. Each brand has search `queries`, a `match` regex the headline must contain, and an optional `exclude` regex. There's also a global `exclude` for noise. The rules are re-applied to stored headlines on every run, so tightening them cleans old data too.
- **Regions:** each headline is tagged with the countries and regions it names (for example "Rawbank … in the DRC" → DR Congo, Middle East & Africa), using the place-name rules in `collector/regions.json`. Headlines that name no place are "Not specified". Google News country editions return nearly the same global articles, so the edition isn't a usable signal for geography.
- **Download report:** the button on the dashboard prints exactly what's on screen, with the active filters listed at the top. Choose "Save as PDF" in the print dialog to get a file.

### YouTube

`collector/collect_youtube.py` searches YouTube (English and French) for each brand through the YouTube Data API, keeps videos whose title or description names the brand, and refreshes view, like and comment counts for every stored video on each run, and keeps a daily history of them per video (90 days) for the interactions chart. Settings are in the `youtube` section of `brands.json`.

- **API key:** a free YouTube Data API v3 key, stored as the Actions secret `YOUTUBE_API_KEY`. To run locally, put `YOUTUBE_API_KEY=...` in a `.env` file at the repo root (git-ignored). Without a key the collector skips quietly.
- **Quota:** each search costs 100 of the 10,000 free daily units. The current settings use about 1,400 a day.

### Reddit

Reddit closed its free feeds and now requires approval and a commercial contract for its API, so `collector/collect_reddit.py` finds Reddit threads through the Brave Search API (`site:reddit.com` queries in the `reddit` section of `brands.json`). Threads must pass the same brand, banking-context and exclude rules as YouTube. Only the thread title, subreddit, date and link are stored: no usernames and no post text.

- **API key:** a Brave Search API key, stored as the Actions secret `BRAVE_API_KEY` (or `BRAVE_API_KEY=...` in `.env` locally). Without a key the collector skips quietly.
- **Usage:** 8 searches per daily run. Run `python collector/collect_reddit.py --backfill` once to search the past year.
- **Limits:** only threads the search engine has indexed; dates are approximate; no upvote or comment counts.

## Reporting items the monitors missed

Each monitor has a **Report a missing headline / video / thread** button. It opens a short GitHub form (`.github/ISSUE_TEMPLATE/missed-item.yml`): monitor, link, title, brands, date, language, publisher and a note.

- When the form is submitted, the **Add reported item** workflow runs `collector/add_missed.py`, which validates the form, saves the item to `docs/data/missed.json`, replies on the issue and closes it. Editing the issue updates the item.
- Only submissions from people with access to the repository are processed. The repository is public, so anyone can read what is written in the form.
- The dashboards merge reported items into their lists. If the crawler also found the item (same Reddit thread or YouTube video, or the same headline for news), it is counted once and tagged *crawler found it too*; otherwise it is tagged *missed by crawler*.
- The **Found by** filter (All / Crawler / Team reports) separates the two, and the **Reported by team** card shows, per brand, how many reported items the crawler also had. That share is a rough, ongoing check of each crawler's coverage.

## Roadmap

- [x] **Phase 0: feasibility and workspace.** Feasibility map, team site and repository.
- [ ] **Phase 1: AI visibility tracker.** Scheduled buyer prompts against ChatGPT, Perplexity, Gemini and Claude. Tracks mentions, rank, share of voice and cited sources against competitors.
- [ ] **Phase 2: focused listening.** *Started: the Google News Monitor and YouTube Monitor are live.* Next: blogs, Reddit, Hacker News and reviews, with AI sentiment, intent and topics, a weekly briefing and alerts. Needs a GDPR review and a private dashboard first.
- [ ] **Phase 3: closed platforms.** Instagram, Facebook, TikTok and LinkedIn can't be built in-house. Decide whether to buy a vendor.

## How we work

1. Every task starts as a GitHub issue.
2. Work on a branch and open a pull request. One teammate reviews before merging into `main`.
3. Anything merged into `docs/` on `main` is published to the team site automatically.

## Ground rules: this repository is public

- **No secrets.** API keys and tokens go in GitHub Actions secrets or a local `.env` file (already git-ignored), never in commits.
- **No personal data.** We store only what publishers make public about their own content: headline or video title, publisher or channel name, date, link and public counts. For Reddit, only the thread title, subreddit, date and link. Never usernames, comments, post or article text.
- **No confidential material.** No customer names, internal figures or anything you wouldn't post publicly.
