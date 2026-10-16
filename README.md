# Job Keyword Finder

Search a field (cyber security, blockchain, business analytics…) and see which **skills, tools, certifications and roles Australian employers are asking for**, based on current job ads.

**Live:** https://rafsunsheikh.github.io/job-keyword-finder/

## How it works

```
GitHub Actions (daily, 05:00 AEST)
  ├─ Adzuna API → listings for each tracked keyword (config/keywords.json)
  ├─ shared/analyze.js → skills (curated dictionary), seniority, titles, salary, locations
  ├─ Claude (weekly per keyword) → summary, kinds of role, skills the dictionary missed
  ├─ commits site/data/*.json  (+ daily history for trend charts)
  └─ deploys site/ to GitHub Pages

Browser (static site)
  ├─ tracked keyword → reads site/data/<slug>.json
  └─ any other keyword → Cloudflare Worker (worker/) → Adzuna → same analysis, cached 6h
```

**Why Adzuna, not Seek or Indeed?** Seek's API is only for employers and recruitment software, and Indeed has closed its job-search API to new sign-ups. Adzuna has a free developer API that gathers Australian listings from many job boards. It returns shortened descriptions (roughly 500 characters), so treat the skill percentages as relative demand, not exact counts.

## Setup

### 1. API keys
- **Adzuna** (required): register at https://developer.adzuna.com and copy the *App ID* and *App Key*.
- **Anthropic** (optional; turns on the AI summaries): create a key at https://console.anthropic.com.

### 2. GitHub repository
1. **Settings → Secrets and variables → Actions → Secrets:** add `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, and optionally `ANTHROPIC_API_KEY`.
2. **Settings → Pages → Source:** choose **GitHub Actions**.
3. **Actions → Refresh data & deploy → Run workflow.** The first run fetches data and publishes the site.

After that it refreshes every day on its own.

### 3. Live search (optional, Cloudflare free tier)
```bash
cd worker
npx wrangler login
npx wrangler secret put ADZUNA_APP_ID
npx wrangler secret put ADZUNA_APP_KEY
npx wrangler deploy          # prints https://job-keyword-finder.<you>.workers.dev
```
Then in GitHub: **Settings → Secrets and variables → Actions → Variables**, add `WORKER_URL` set to that URL, and re-run the workflow. Until you do this, live search shows a friendly "not switched on yet" message.

## Local development

```bash
npm install
npm test                       # unit tests for matching & analysis
npm run refresh:mock           # synthetic data → site/data-mock (no keys needed)
npm run dev                    # http://localhost:8137/?mock
ADZUNA_APP_ID=… ADZUNA_APP_KEY=… npm run refresh   # real data → site/data
```

## Customising

- **Tracked keywords:** edit `config/keywords.json`. Each keyword runs one or more Adzuna queries (`what`, `what_phrase`, `what_exclude`, …) and the results are merged and de-duplicated.
- **Skills dictionary:** `shared/skills-dictionary.js`. The Claude pass lists often-mentioned skills that aren't in the dictionary yet (`insights.additional_skills` in each data file), which is the easiest way to grow it.
- **Claude model & frequency:** `claude.model` and `claude.refreshDays` in `config/keywords.json`, or set a `CLAUDE_MODEL` env var. Use `--force-claude`, or the workflow's checkbox, to regenerate now.

## Costs

| Piece | Cost |
|---|---|
| GitHub Pages + Actions (public repo) | Free |
| Adzuna API | Free tier. The daily run makes about 16 calls; live searches are cached for 6 hours. |
| Cloudflare Worker | Free tier (100k requests/day) |
| Claude | About 15k input tokens per keyword per refresh. With 6 keywords refreshed weekly on `claude-opus-5`, that's roughly $0.50–1 a week. Switch to `claude-sonnet-5` to cut this by more than half. |

## Attribution

Job data from [Adzuna](https://www.adzuna.com.au). Listing links go to the original ads.
