// Thin Adzuna Jobs API client. Runs unchanged in Node 20+ (pipeline) and
// Cloudflare Workers (live search) — both have global fetch.
// API docs: https://developer.adzuna.com/docs/search

const BASE = "https://api.adzuna.com/v1/api/jobs";
const RESULTS_PER_PAGE = 50; // Adzuna's maximum

export class AdzunaError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "AdzunaError";
    this.status = status;
  }
}

/**
 * Fetch one page of results for a single query.
 * `query` holds Adzuna search params, e.g. { what_phrase: "cyber security" }.
 */
export async function searchPage({ appId, appKey, country = "au", page = 1, query, maxDaysOld }) {
  const params = new URLSearchParams({
    app_id: appId,
    app_key: appKey,
    results_per_page: String(RESULTS_PER_PAGE),
    "content-type": "application/json",
  });
  if (maxDaysOld) params.set("max_days_old", String(maxDaysOld));
  for (const [k, v] of Object.entries(query)) params.set(k, v);

  const res = await fetch(`${BASE}/${country}/search/${page}?${params}`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new AdzunaError(`Adzuna ${res.status}: ${body.slice(0, 200)}`, res.status);
  }
  const data = await res.json();
  return { count: data.count ?? 0, jobs: (data.results ?? []).map(normalizeJob) };
}

/**
 * Run several queries (each for `pagesPerQuery` pages) and merge the results,
 * de-duplicated by Adzuna job id. `totalMatching` is the sum of each query's
 * reported count, so it is an upper-bound estimate when queries overlap.
 */
export async function searchMany({ appId, appKey, country, queries, pagesPerQuery = 1, maxDaysOld }) {
  const byId = new Map();
  let totalMatching = 0;
  for (const query of queries) {
    for (let page = 1; page <= pagesPerQuery; page++) {
      const { count, jobs } = await searchPage({ appId, appKey, country, page, query, maxDaysOld });
      if (page === 1) totalMatching += count;
      for (const job of jobs) byId.set(job.id, job);
      if (jobs.length < RESULTS_PER_PAGE) break; // no more pages
    }
  }
  return { totalMatching, jobs: [...byId.values()] };
}

export function normalizeJob(r) {
  return {
    id: String(r.id),
    title: cleanText(r.title),
    company: r.company?.display_name ?? null,
    location: r.location?.display_name ?? null,
    area: r.location?.area ?? [],
    description: cleanText(r.description),
    salaryMin: numOrNull(r.salary_min),
    salaryMax: numOrNull(r.salary_max),
    // Adzuna estimates salaries for ads that don't state one; "1" marks those.
    salaryPredicted: String(r.salary_is_predicted) === "1",
    contractType: r.contract_type ?? null, // "permanent" | "contract"
    contractTime: r.contract_time ?? null, // "full_time" | "part_time"
    category: r.category?.label ?? null,
    created: r.created ?? null,
    url: r.redirect_url ?? null,
  };
}

const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

// Adzuna wraps matched terms in <strong> and returns HTML entities.
export function cleanText(s) {
  if (!s) return "";
  return String(s)
    .replace(/<[^>]*>/g, " ")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m])
    .replace(/\s+/g, " ")
    .trim();
}

function numOrNull(n) {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? v : null;
}
