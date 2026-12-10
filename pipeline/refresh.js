// Daily data refresh: fetch listings for each tracked keyword, analyse them,
// optionally enrich with Claude, and write static JSON the site reads.
//
//   ADZUNA_APP_ID=… ADZUNA_APP_KEY=… [ANTHROPIC_API_KEY=…] node pipeline/refresh.js
//   node pipeline/refresh.js --mock           # offline, synthetic fixture → site/data-mock
//   node pipeline/refresh.js --force-claude   # ignore claude.refreshDays
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { searchMany } from "../shared/adzuna.js";
import { analyzeJobs, sampleListings } from "../shared/analyze.js";
import { enrichWithClaude } from "./claude.js";

const HISTORY_DAYS = 365;
export const MISSING_KEYS_MESSAGE =
  "Set ADZUNA_APP_ID and ADZUNA_APP_KEY (free at https://developer.adzuna.com), or run with --mock.";

export const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const readJson = async (url, fallback) => {
  try {
    return JSON.parse(await readFile(url, "utf8"));
  } catch {
    return fallback;
  }
};
const writeJson = (url, data) => writeFile(url, JSON.stringify(data, null, 1) + "\n");

// Runs the refresh and writes JSON into `outDir` (a file URL ending in "/").
// Returns { written, failures, total }. Throws when real mode has no keys.
export async function refresh({ mock = false, forceClaude = false, outDir, env = process.env, log = console } = {}) {
  const MOCK = mock;
  const FORCE_CLAUDE = forceClaude;
  const OUT = outDir ?? new URL(MOCK ? "../site/data-mock/" : "../site/data/", import.meta.url);
  const config = await readJson(new URL("../config/keywords.json", import.meta.url));
  const { ADZUNA_APP_ID: appId, ADZUNA_APP_KEY: appKey, ANTHROPIC_API_KEY } = env;
  if (!MOCK && !(appId && appKey)) throw new Error(MISSING_KEYS_MESSAGE);
  const fixture = MOCK ? await readJson(new URL("../fixtures/sample-jobs.json", import.meta.url)) : null;
  const useClaude = Boolean(ANTHROPIC_API_KEY) && !MOCK;
  if (!useClaude) log.log(MOCK ? "Mock mode: Claude pass skipped." : "ANTHROPIC_API_KEY not set: Claude pass skipped.");

  await mkdir(new URL("history/", OUT), { recursive: true });
  const today = new Date().toISOString().slice(0, 10);
  const index = [];
  let failures = 0;

  for (const kw of config.keywords) {
    const slug = slugify(kw.label);
    const file = new URL(`${slug}.json`, OUT);
    const previous = await readJson(file, null);
    try {
      const { totalMatching, jobs } = MOCK
        ? { totalMatching: fixture.keywords[kw.label]?.totalMatching ?? 0, jobs: fixture.keywords[kw.label]?.jobs ?? [] }
        : await searchMany({ appId, appKey, country: config.country, queries: kw.queries, pagesPerQuery: config.pagesPerQuery, maxDaysOld: config.maxDaysOld });

      const analysis = analyzeJobs(jobs);
      const insights = await getInsights({ kw, jobs, analysis, previous, config, useClaude, forceClaude: FORCE_CLAUDE, env, log, mockInsights: fixture?.insights?.[kw.label] });

      const record = {
        keyword: { slug, label: kw.label },
        generatedAt: new Date().toISOString(),
        source: "adzuna",
        mock: MOCK || undefined,
        totalMatching,
        analysis,
        insights,
        samples: sampleListings(jobs),
      };
      await writeJson(file, record);
      await appendHistory(OUT, slug, today, record);
      index.push(indexEntry(record));
      log.log(`✓ ${kw.label}: ${jobs.length} listings analysed (${totalMatching} matching), ${analysis.skills.length} skills`);
    } catch (err) {
      failures++;
      log.error(`✗ ${kw.label}: ${err.message}`);
      if (previous) index.push(indexEntry(previous)); // keep yesterday's data live
    }
  }

  await writeJson(new URL("index.json", OUT), {
    generatedAt: new Date().toISOString(),
    mock: MOCK || undefined,
    keywords: index,
  });
  return { written: index.length, failures, total: config.keywords.length };
}

async function getInsights({ kw, jobs, analysis, previous, config, useClaude, forceClaude, env, log, mockInsights }) {
  if (mockInsights) return mockInsights;
  const prior = previous?.insights ?? null;
  const ageDays = prior ? (Date.now() - Date.parse(prior.generatedAt)) / 86_400_000 : Infinity;
  if (!useClaude || jobs.length === 0) return prior;
  if (!forceClaude && ageDays < config.claude.refreshDays) return prior;
  try {
    const insights = await enrichWithClaude({
      keyword: kw.label,
      jobs,
      dictionarySkills: analysis.skills,
      model: env.CLAUDE_MODEL || config.claude.model,
    });
    log.log(`  Claude: ${insights.usage.input} in / ${insights.usage.output} out tokens`);
    return insights;
  } catch (err) {
    log.warn(`  Claude pass failed for ${kw.label}, keeping previous insights: ${err.message}`);
    return prior;
  }
}

async function appendHistory(OUT, slug, date, record) {
  const file = new URL(`history/${slug}.json`, OUT);
  const history = (await readJson(file, [])).filter((h) => h.date !== date);
  history.push({
    date,
    totalMatching: record.totalMatching,
    sampleSize: record.analysis.sampleSize,
    medianSalary: record.analysis.salary.median,
    skills: Object.fromEntries(record.analysis.skills.slice(0, 25).map((s) => [s.name, s.pct])),
  });
  await writeJson(file, history.slice(-HISTORY_DAYS));
}

function indexEntry(r) {
  return {
    slug: r.keyword.slug,
    label: r.keyword.label,
    generatedAt: r.generatedAt,
    totalMatching: r.totalMatching,
    sampleSize: r.analysis.sampleSize,
    topSkills: r.analysis.skills.slice(0, 5).map((s) => s.name),
  };
}

// Command line entry point (skipped when this file is imported by tests or the build).
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = new Set(process.argv.slice(2));
  refresh({ mock: args.has("--mock"), forceClaude: args.has("--force-claude") })
    .then(({ failures, total }) => {
      if (failures === total) {
        console.error("Every keyword failed; the previous data (if any) was kept.");
        process.exit(1);
      }
    })
    .catch((err) => {
      console.error(err.message ?? err);
      process.exit(1);
    });
}
