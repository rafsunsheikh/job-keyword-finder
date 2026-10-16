import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeJobs, normalizeTitle, seniorityOf, skillsInJob } from "../shared/analyze.js";
import { cleanText, normalizeJob } from "../shared/adzuna.js";

const job = (title, description, extra = {}) => ({ title, description, area: ["Australia", "NSW"], ...extra });
const names = (j) => skillsInJob(j).map((s) => s.name);

test("matches skills with symbols and aliases", () => {
  const n = names(job("Developer", "C++, C#, Power BI, PowerBI and ISO/IEC 27001. NV1 required."));
  for (const s of ["C++", "C#", "Power BI", "ISO 27001", "NV1"]) assert.ok(n.includes(s), s);
});

test("avoids common false positives", () => {
  const n = names(job("Analyst", "Join the rest of the team. You will excel at penetration testing. Pam will onboard you."));
  for (const s of ["APIs", "Excel", "Software testing", "PAM"]) assert.ok(!n.includes(s), s);
  assert.ok(n.includes("Penetration testing"));
});

test("Java does not match JavaScript", () => {
  assert.ok(!names(job("Dev", "Strong JavaScript skills")).includes("Java"));
});

test("seniority buckets", () => {
  assert.equal(seniorityOf("Graduate Security Analyst"), "Graduate / Entry");
  assert.equal(seniorityOf("Senior Security Architect"), "Senior");
  assert.equal(seniorityOf("Senior Manager, Cyber"), "Manager / Head");
  assert.equal(seniorityOf("Lead Data Engineer"), "Lead / Principal");
  assert.equal(seniorityOf("Data Analyst"), "Mid-level / Unspecified");
});

test("title normalisation strips seniority and suffixes", () => {
  assert.equal(normalizeTitle("Senior Cyber Security Analyst - SOC (Remote)"), "Cyber Security Analyst");
  assert.equal(normalizeTitle("junior data analyst, marketing"), "Data Analyst");
});

test("analyzeJobs: counts once per job, percentages, salary ignores predicted/hourly", () => {
  const jobs = [
    job("Data Analyst", "SQL SQL SQL and Tableau", { salaryMin: 90000, salaryMax: 110000 }),
    job("Data Analyst", "SQL and Python", { salaryMin: 80000, salaryMax: 100000 }),
    job("Data Analyst", "Python", { salaryMin: 120000, salaryMax: 140000 }),
    job("Data Analyst", "Excel", { salaryMin: 500000, salaryMax: 600000, salaryPredicted: true }),
    job("Data Analyst", "Excel", { salaryMin: 60, salaryMax: 80 }),
  ];
  const a = analyzeJobs(jobs);
  const sql = a.skills.find((s) => s.name === "SQL");
  assert.equal(sql.count, 2);
  assert.equal(sql.pct, 40);
  assert.deepEqual(a.salary, { n: 3, median: 100000, p25: 90000, p75: 100000 });
  assert.equal(a.titles[0].title, "Data Analyst");
});

test("empty input is safe", () => {
  const a = analyzeJobs([]);
  assert.equal(a.sampleSize, 0);
  assert.deepEqual(a.skills, []);
});

test("adzuna normalisation strips markup and flags predicted salaries", () => {
  assert.equal(cleanText("<strong>Cyber</strong> &amp; cloud"), "Cyber & cloud");
  const j = normalizeJob({ id: 1, title: "<strong>SOC</strong> Analyst", description: "x", salary_is_predicted: "1", salary_min: 90000, company: { display_name: "Acme" } });
  assert.equal(j.title, "SOC Analyst");
  assert.equal(j.salaryPredicted, true);
  assert.equal(j.company, "Acme");
});
