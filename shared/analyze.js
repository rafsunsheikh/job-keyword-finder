// Pure analysis of a batch of normalized jobs. Shared by the daily pipeline
// and the live-search Worker, so both produce the same shape.
import { SKILLS } from "./skills-dictionary.js";

const SENIORITY = [
  ["Graduate / Entry", /\b(graduate|grad|junior|jnr|entry[- ]level|trainee|intern(ship)?|cadet|apprentice)\b/i],
  ["Manager / Head", /\b(manager|head of|director|chief|ciso|cto|cio|vp|gm)\b/i],
  ["Lead / Principal", /\b(lead|principal|staff)\b/i],
  ["Senior", /\b(senior|snr|sr\.?)\b/i],
];

/** Which dictionary skills appear in one job (each counted once per job). */
export function skillsInJob(job) {
  const text = `${job.title} ${job.description}`;
  return SKILLS.filter((s) => s.regex.test(text));
}

export function seniorityOf(title) {
  for (const [level, re] of SENIORITY) if (re.test(title)) return level;
  return "Mid-level / Unspecified";
}

/** Collapse "Senior Cyber Security Analyst - SOC (Remote)" → "Cyber Security Analyst". */
export function normalizeTitle(title) {
  return title
    .replace(/\s*[\(\[].*?[\)\]]\s*/g, " ")
    .split(/\s[-–|:]\s|,/)[0]
    .replace(/\b(senior|snr|sr\.?|junior|jnr|graduate|lead|principal|mid[- ]level|entry[- ]level)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function analyzeJobs(jobs) {
  const n = jobs.length;
  const pct = (count) => (n ? Math.round((count / n) * 1000) / 10 : 0);

  const skillCounts = new Map();
  for (const job of jobs) {
    for (const s of skillsInJob(job)) {
      const entry = skillCounts.get(s.name) ?? { name: s.name, category: s.category, count: 0 };
      entry.count++;
      skillCounts.set(s.name, entry);
    }
  }
  const skills = [...skillCounts.values()]
    .map((s) => ({ ...s, pct: pct(s.count) }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return {
    sampleSize: n,
    skills,
    categories: rollupCategories(skills),
    seniority: tally(jobs.map((j) => seniorityOf(j.title))).map(([level, count]) => ({ level, count, pct: pct(count) })),
    titles: tally(jobs.map((j) => normalizeTitle(j.title)).filter(Boolean)).slice(0, 15).map(([title, count]) => ({ title, count })),
    locations: tally(jobs.map((j) => j.area?.[1] ?? j.location).filter(Boolean)).slice(0, 8).map(([name, count]) => ({ name, count })),
    companies: tally(jobs.map((j) => j.company).filter(Boolean)).slice(0, 10).map(([name, count]) => ({ name, count })),
    workType: {
      permanent: jobs.filter((j) => j.contractType === "permanent").length,
      contract: jobs.filter((j) => j.contractType === "contract").length,
      fullTime: jobs.filter((j) => j.contractTime === "full_time").length,
      partTime: jobs.filter((j) => j.contractTime === "part_time").length,
    },
    salary: salaryStats(jobs),
  };
}

function rollupCategories(skills) {
  const out = {};
  for (const s of skills) (out[s.category] ??= []).push(s.name);
  return out;
}

function tally(values) {
  const m = new Map();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
}

// Only advertised (not Adzuna-predicted) annual salaries.
function salaryStats(jobs) {
  const mids = jobs
    .filter((j) => !j.salaryPredicted && (j.salaryMin || j.salaryMax))
    .map((j) => ((j.salaryMin ?? j.salaryMax) + (j.salaryMax ?? j.salaryMin)) / 2)
    .filter((v) => v >= 30000 && v <= 1000000) // drop hourly/daily rates
    .sort((a, b) => a - b);
  if (mids.length < 3) return { n: mids.length, median: null, p25: null, p75: null };
  const q = (p) => Math.round(mids[Math.floor((mids.length - 1) * p)] / 1000) * 1000;
  return { n: mids.length, median: q(0.5), p25: q(0.25), p75: q(0.75) };
}

/** Small public sample of listings to show with links back to the ad. */
export function sampleListings(jobs, limit = 12) {
  return [...jobs]
    .sort((a, b) => String(b.created).localeCompare(String(a.created)))
    .slice(0, limit)
    .map((j) => ({
      title: j.title,
      company: j.company,
      location: j.location,
      created: j.created,
      url: j.url,
      salary: !j.salaryPredicted && (j.salaryMin || j.salaryMax) ? { min: j.salaryMin, max: j.salaryMax } : null,
      skills: skillsInJob(j).slice(0, 6).map((s) => s.name),
    }));
}
