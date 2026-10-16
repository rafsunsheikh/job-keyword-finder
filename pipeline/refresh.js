// Daily data refresh: fetch listings for each tracked keyword, analyse them,
// optionally enrich with Claude, and write static JSON the site reads.
//
//   ADZUNA_APP_ID=… ADZUNA_APP_KEY=… [ANTHROPIC_API_KEY=…] node pipeline/refresh.js
//   node pipeline/refresh.js --mock           # offline, synthetic fixture → site/data-mock
//   node pipeline/refresh.js --force-claude   # ignore claude.refreshDays
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { searchMany } from "../shared/adzuna.js";
import { analyzeJobs, sampleListings } from "../shared/analyze.js";
import { enrichWithClaude } from "./claude.js";

const args = new Set(process.argv.slice(2));
const MOCK = args.has("--mock");
const FORCE_CLAUDE = args.has("--force-claude");
const OUT = new URL(MOCK ? "../site/data-mock/" : "../site/data/", import.meta.url);
const HISTORY_DAYS = 365;

export const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const readJson = async (url, fallback) => {
  try {
    return JSON.parse(await readFile(url, "utf8"));
  } catch {
    return fallback;
  }
};
const writeJson = (url, data) => writeFile(url, JSON.stringify(data, null, 1) + "\n");

async function main() {
  const config = await readJson(new URL("../config/keywords.json", import.meta.url));
  const { ADZUNA_APP_ID: appId, ADZUNA_APP_KEY: appKey, ANTHROPIC_API_KEY } = process.env;
  if (!MOCK && !(appId && appKey)) {
    console.error("Set ADZUNA_APP_ID and ADZUNA_APP_KEY (free at https://developer.adzuna.com), or run with --mock.");
    process.exit(1);
  }
  const fixture = MOCK ? await readJson(new URL("../fixtures/sample-jobs.json", import.meta.url)) : null;
  const useClaude = Boolean(ANTHROPIC_API_KEY) && !MOCK;
  if (!useClaude) console.log(MOCK ? "Mock mode: Claude pass skipped." : "ANTHROPIC_API_KEY not set: Claude pass skipped.");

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
      const insights = await getInsights({ kw, jobs, analysis, previous, config, useClaude, mockInsights: fixture?.insights?.[kw.label] });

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
      await appendHistory(slug, today, record);
      index.push(indexEntry(record));
      console.log(`✓ ${kw.label}: ${jobs.length} listings analysed (${totalMatching} matching), ${analysis.skills.length} skills`);
    } catch (err) {
      failures++;
      console.error(`✗ ${kw.label}: ${err.message}`);
      if (previous) index.push(indexEntry(previous)); // keep yesterday's data live
    }
  }

  await writeJson(new URL("index.json", OUT), {
    generatedAt: new Date().toISOString(),
    mock: MOCK || undefined,
    keywords: index,
  });
  if (failures === config.keywords.length) process.exit(1);
}

async function getInsights({ kw, jobs, analysis, previous, config, useClaude, mockInsights }) {
  if (mockInsights) return mockInsights;
  const prior = previous?.insights ?? null;
  const ageDays = prior ? (Date.now() - Date.parse(prior.generatedAt)) / 86_400_000 : Infinity;
  if (!useClaude || jobs.length === 0) return prior;
  if (!FORCE_CLAUDE && ageDays < config.claude.refreshDays) return prior;
  try {
    const insights = await enrichWithClaude({
      keyword: kw.label,
      jobs,
      dictionarySkills: analysis.skills,
      model: process.env.CLAUDE_MODEL || config.claude.model,
    });
    console.log(`  Claude: ${insights.usage.input} in / ${insights.usage.output} out tokens`);
    return insights;
  } catch (err) {
    console.warn(`  Claude pass failed for ${kw.label}, keeping previous insights: ${err.message}`);
    return prior;
  }
}

async function appendHistory(slug, date, record) {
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

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
