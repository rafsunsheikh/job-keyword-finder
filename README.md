# Job Keyword Finder

Search a field (cyber security, blockchain, business analytics…) and see which **skills, tools, certifications and roles Australian employers are asking for**, based on current job ads.

**Live:** https://rafsunsheikh.github.io/job-keyword-finder/

Jobs by [Adzuna](https://www.adzuna.com.au). Job and salary data come from [the Adzuna API](https://developer.adzuna.com).

## How it works

```
GitHub Actions (daily, 05:00 AEST)
  ├─ Adzuna API → listings for each tracked keyword (config/keywords.json)
  ├─ shared/analyze.js → skills (curated dictionary), seniority, titles, salary, locations
  ├─ Claude (weekly per keyword) → summary, kinds of role, skills the dictionary missed
  ├─ commits site/data/*.json  (+ daily history for trend charts)
  ├─ pipeline/build-site.js → copies site/ to _site/ (sample data if there is no snapshot yet)
  └─ deploys _site/ to GitHub Pages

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
1. **Settings → Pages → Source:** choose **GitHub Actions**.
2. **Settings → Secrets and variables → Actions → Secrets:** add `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, and optionally `ANTHROPIC_API_KEY`.
3. **Actions → Refresh data & deploy → Run workflow.** The first run fetches data and publishes the site.

After that it refreshes every day on its own.

**Before the keys are added** the site still deploys. With no data snapshot committed yet it shows sample data built from `fixtures/sample-jobs.json` (made-up ads), with a notice saying so and the date it was built. Once a refresh has run, the page shows the latest committed snapshot, and says so with its date if the daily refresh stops updating it for more than two days. A failed refresh does not stop the deploy; the previous snapshot stays live.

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
npm run build                  # the folder Pages publishes → _site/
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

## Method and limits

- Skills are counted once per ad from the title and description, using the hand-made dictionary in `shared/skills-dictionary.js`.
- Adzuna returns only about the first 500 characters of each description, so read the percentages as relative demand, not exact counts.
- The daily run reads up to 50 ads per search phrase from the last 60 days. Duplicate ads posted by different recruiters can still appear.
- Salaries are used only when the ad states one; Adzuna's predicted salaries are left out.
- The AI summaries are written by Claude from the same ads and are a rough guide.

## Attribution

Jobs by [Adzuna](https://www.adzuna.com.au). Adzuna's API terms ask that every displayed ad is labelled with a link to Adzuna and that Adzuna is credited as the source of the vacancy and salary data wherever it is published; the site does both (a "Jobs by Adzuna" link on each listing and in the footer). Listing links go to the original ads.

## History of this repository

- **The original project** was started on 16 October 2026 on my own computer and was never put on GitHub. Its one commit ("checkpoint commit") is the first commit here, with the same date and message; only its email address was changed to GitHub's private address.
- **What changed on 10 December 2026.** One new commit prepared it for the public: the MIT licence, the Adzuna credit on every listing, sample data until the API keys are added, and safer workflow permissions.

## Licence

[MIT](LICENSE), copyright 2026 Md Rafsun Sheikh. The job data belongs to Adzuna and the original advertisers and is not covered by this licence.
