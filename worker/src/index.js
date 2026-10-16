// Cloudflare Worker: live search for keywords that aren't pre-computed.
// Keeps the Adzuna key server-side and caches each result for 6 hours.
//   GET /search?q=penetration+tester
import { searchMany, AdzunaError } from "../../shared/adzuna.js";
import { analyzeJobs, sampleListings } from "../../shared/analyze.js";

const CACHE_SECONDS = 6 * 60 * 60;
const MIN_RESULTS = 20;
const VALID_QUERY = /^[\p{L}\p{N} +#.&/-]{2,60}$/u;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET" || url.pathname !== "/search") return json({ error: "Not found" }, 404, cors);

    const q = (url.searchParams.get("q") ?? "").trim().replace(/\s+/g, " ");
    if (!VALID_QUERY.test(q)) return json({ error: "Enter 2–60 letters, numbers or spaces." }, 400, cors);

    const cacheKey = new Request(`https://cache.internal/search?q=${encodeURIComponent(q.toLowerCase())}`);
    const cached = await caches.default.match(cacheKey);
    if (cached) return withHeaders(cached, cors);

    try {
      const body = await runSearch(q, env);
      const response = json(body, 200, { "Cache-Control": `public, max-age=${CACHE_SECONDS}` });
      ctx.waitUntil(caches.default.put(cacheKey, response.clone()));
      return withHeaders(response, cors);
    } catch (err) {
      const status = err instanceof AdzunaError && err.status === 429 ? 429 : 502;
      console.error(err);
      return json({ error: status === 429 ? "Job search is busy — try again in a minute." : "Job search failed." }, status, cors);
    }
  },
};

async function runSearch(q, env) {
  const base = { appId: env.ADZUNA_APP_ID, appKey: env.ADZUNA_APP_KEY, country: "au", pagesPerQuery: 1, maxDaysOld: 60 };
  // Exact phrase first for multi-word queries ("business analytics"), then
  // widen to all-words if the phrase is too rare to say anything useful.
  let result = await searchMany({ ...base, queries: [q.includes(" ") ? { what_phrase: q } : { what: q }] });
  if (q.includes(" ") && result.jobs.length < MIN_RESULTS) {
    result = await searchMany({ ...base, queries: [{ what: q }] });
  }
  return {
    keyword: { slug: null, label: q },
    generatedAt: new Date().toISOString(),
    source: "adzuna",
    live: true,
    totalMatching: result.totalMatching,
    analysis: analyzeJobs(result.jobs),
    insights: null,
    samples: sampleListings(result.jobs),
  };
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const allowed = (env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim());
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] ?? "",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    Vary: "Origin",
  };
}

function json(body, status, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}

function withHeaders(response, headers) {
  const r = new Response(response.body, response);
  for (const [k, v] of Object.entries(headers)) r.headers.set(k, v);
  return r;
}
