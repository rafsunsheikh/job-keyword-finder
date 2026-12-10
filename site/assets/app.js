// Job Keyword Finder: static frontend.
// Tracked keywords load pre-computed JSON from data/; anything else goes to
// the live-search Worker (config.js → workerUrl).

import { dataStatus } from "./status.js";

const CONFIG = window.JKF_CONFIG ?? {};
const params0 = new URLSearchParams(location.search);
const DATA = params0.has("mock") ? "data-mock/" : "data/";

const $ = (sel) => document.querySelector(sel);
const results = $("#results");
const tooltip = $("#tooltip");
let index = null;
let skillFilter = "All";

// ---------- helpers ----------
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const safeUrl = (u) => (/^https?:\/\//i.test(u ?? "") ? u : "#");
const fmtInt = (n) => (n == null ? "–" : Number(n).toLocaleString("en-AU"));
const fmtMoney = (n) => (n == null ? "–" : `$${Math.round(n / 1000)}k`);
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "");
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function getJson(url) {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw Object.assign(new Error(body.error || `Request failed (${res.status})`), { status: res.status });
  }
  return res.json();
}

// ---------- routing ----------
async function route() {
  const p = new URLSearchParams(location.search);
  const k = p.get("k");
  const q = p.get("q");
  $("#q").value = q ?? (k ? index?.keywords.find((x) => x.slug === k)?.label ?? "" : "");
  renderChips(k);
  skillFilter = "All";

  if (k) return showTracked(k);
  if (q) return showLive(q);
  const first = index?.keywords[0];
  if (first) return showTracked(first.slug, { replace: true });
  results.innerHTML = `<p class="empty">No data yet. The daily refresh has not run.</p>`;
}

function navigate(search, { replace = false } = {}) {
  const url = `${location.pathname}?${search}${params0.has("mock") ? "&mock" : ""}`;
  history[replace ? "replaceState" : "pushState"](null, "", url);
  route();
}

$("#search").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = $("#q").value.trim();
  if (!q) return;
  // A search that matches a tracked keyword uses its richer daily snapshot.
  const tracked = index?.keywords.find((x) => x.label.toLowerCase() === q.toLowerCase() || x.slug === slugify(q));
  navigate(tracked ? `k=${tracked.slug}` : `q=${encodeURIComponent(q)}`);
});
window.addEventListener("popstate", route);

function renderChips(active) {
  const nav = $("#tracked");
  if (!index?.keywords.length) return (nav.innerHTML = "");
  nav.innerHTML = index.keywords
    .map((kw) => `<a class="chip" href="?k=${esc(kw.slug)}" data-k="${esc(kw.slug)}" ${kw.slug === active ? 'aria-current="true"' : ""}>${esc(kw.label)}</a>`)
    .join("");
  nav.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      navigate(`k=${a.dataset.k}`);
    }),
  );
}

// ---------- views ----------
async function showTracked(slug, opts) {
  if (opts?.replace) return navigate(`k=${slug}`, opts);
  loading();
  try {
    const [data, history] = await Promise.all([
      getJson(`${DATA}${slug}.json`),
      getJson(`${DATA}history/${slug}.json`).catch(() => []),
    ]);
    render(data, history);
  } catch (err) {
    showError(`Couldn't load this keyword (${esc(err.message)}).`);
  }
}

async function showLive(q) {
  if (!CONFIG.workerUrl) {
    return showError(`Searching for any phrase isn’t switched on yet, so there are no results for “${esc(q)}”. Pick one of the fields above instead.`);
  }
  loading();
  try {
    const data = await getJson(`${CONFIG.workerUrl.replace(/\/$/, "")}/search?q=${encodeURIComponent(q)}`);
    if (!data.analysis.sampleSize) return showError(`No current listings found for “${esc(q)}”. Try a broader term.`);
    render(data, []);
  } catch (err) {
    showError(esc(err.message));
  }
}

function loading() {
  results.innerHTML = `<div class="skeleton" aria-label="Loading"></div>`;
}
function showError(msg) {
  results.innerHTML = `<p class="error">${msg}</p>`;
}

function render(data, history) {
  const a = data.analysis;
  const top = a.skills[0];
  const perm = a.workType.permanent + a.workType.contract;
  const kind = data.mock
    ? `<span class="badge badge-sample">Sample data</span>`
    : data.live
      ? `<span class="badge">Live search</span>`
      : `<span class="badge">Daily snapshot</span>`;
  const meta = data.mock
    ? `${fmtInt(a.sampleSize)} made-up example listings · sample built ${fmtDate(data.generatedAt)}`
    : `${fmtInt(a.sampleSize)} recent listings analysed · updated ${fmtDate(data.generatedAt)}`;

  results.innerHTML = `
    <div class="result-head">
      <h2>${esc(data.keyword.label)}${kind}</h2>
      <p class="meta">${meta}</p>
    </div>

    <section class="grid stats" aria-label="Summary">
      ${stat("Matching listings", `≈${fmtInt(data.totalMatching)}`, "on Adzuna, last 60 days")}
      ${stat("Median advertised salary", fmtMoney(a.salary.median), a.salary.median ? `${fmtMoney(a.salary.p25)}–${fmtMoney(a.salary.p75)} middle half · ${a.salary.n} ads` : `too few ads state a salary`)}
      ${stat("Most requested skill", top ? esc(top.name) : "–", top ? `in ${top.pct}% of listings` : "")}
      ${stat("Permanent roles", perm ? `${Math.round((a.workType.permanent / perm) * 100)}%` : "–", perm ? `${a.workType.contract} contract of ${perm} stated` : "work type not stated")}
    </section>

    ${insightsCard(data.insights, data.mock)}

    <section class="card" aria-labelledby="skills-h">
      <h3 id="skills-h">Skills employers ask for</h3>
      <p class="sub">Share of listings that mention each skill, tool or certification</p>
      <div class="filters" id="skill-filters"></div>
      <div class="bars" id="skill-bars"></div>
    </section>

    <div class="grid two">
      <section class="card" aria-labelledby="sen-h">
        <h3 id="sen-h">Seniority</h3>
        <p class="sub">From job titles</p>
        <div class="bars">${a.seniority.map((s) => barRow(s.level, s.pct, `${s.count} of ${a.sampleSize} listings`)).join("")}</div>
      </section>
      <section class="card" aria-labelledby="titles-h">
        <h3 id="titles-h">Common job titles</h3>
        <p class="sub">Grouped, with seniority words removed</p>
        ${rankedList(a.titles.slice(0, 10).map((t) => [t.title, t.count]))}
      </section>
    </div>

    ${trendCard(history)}

    <div class="grid two">
      <section class="card" aria-labelledby="loc-h">
        <h3 id="loc-h">Where the jobs are</h3>
        <p class="sub">By state or region</p>
        ${rankedList(a.locations.map((l) => [l.name, l.count]))}
      </section>
      <section class="card" aria-labelledby="co-h">
        <h3 id="co-h">Most active advertisers</h3>
        <p class="sub">Includes recruitment agencies</p>
        ${rankedList(a.companies.slice(0, 8).map((c) => [c.name, c.count]))}
      </section>
    </div>

    <section class="card" aria-labelledby="list-h">
      <h3 id="list-h">Recent listings</h3>
      <p class="sub">A sample of the ads analysed. Links open the original ad.</p>
      <div class="listings">${data.samples.map(listingCard).join("")}</div>
    </section>
  `;
  renderSkills(a);
  if (history.length >= 2) drawTrend($("#trend-chart"), history);
  bindTooltips(results);
}

function stat(label, value, note) {
  return `<div class="card stat"><p class="label">${label}</p><p class="value">${value}</p><p class="note">${note}</p></div>`;
}

function barRow(label, pct, detail) {
  const tip = `<strong>${esc(label)}</strong>${pct}% · ${esc(detail)}`;
  return `<div class="bar-row" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(label)}: ${pct}%, ${esc(detail)}">
    <span class="bar-label">${esc(label)}</span>
    <span class="bar-track"><span class="bar" style="width:${Math.max(0, Math.min(100, pct))}%; display:block"></span></span>
    <span class="bar-value">${pct}%</span>
  </div>`;
}

function renderSkills(a) {
  const cats = ["All", ...Object.keys(a.categories).sort((x, y) => a.categories[y].length - a.categories[x].length)];
  const filters = $("#skill-filters");
  filters.innerHTML = cats
    .map((c) => `<button type="button" class="chip" aria-pressed="${c === skillFilter}" data-cat="${esc(c)}">${esc(c)}</button>`)
    .join("");
  filters.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      skillFilter = b.dataset.cat;
      renderSkills(a);
    }),
  );
  const list = a.skills.filter((s) => skillFilter === "All" || s.category === skillFilter).slice(0, 20);
  // Scale to the top skill so short bars stay readable; labels carry the true %.
  const max = list[0]?.pct || 1;
  $("#skill-bars").innerHTML = list.length
    ? list
        .map((s) =>
          barRow(s.name, s.pct, `${s.count} of ${a.sampleSize} listings · ${s.category}`).replace(
            /width:[\d.]+%/,
            `width:${(s.pct / max) * 100}%`,
          ),
        )
        .join("")
    : `<p class="sub">No dictionary skills found in these listings.</p>`;
  bindTooltips($("#skill-bars"));
}

function rankedList(rows) {
  if (!rows.length) return `<p class="sub">Not enough data.</p>`;
  return `<ol class="ranked">${rows.map(([name, n]) => `<li><span>${esc(name)}</span><span class="count">${fmtInt(n)}</span></li>`).join("")}</ol>`;
}

function insightsCard(ins, sample = false) {
  if (!ins) return "";
  const types = (ins.job_types ?? [])
    .map(
      (t) => `<div class="job-type">
        <h4>${esc(t.name)}</h4>
        <p>${esc(t.description)}</p>
        <div class="share">~${esc(t.approx_share_pct)}% of listings · e.g. ${esc((t.example_titles ?? []).slice(0, 2).join(", "))}</div>
      </div>`,
    )
    .join("");
  const trends = (ins.notable_trends ?? []).map((t) => `<li>${esc(t)}</li>`).join("");
  const extra = (ins.additional_skills ?? []).map((s) => `<span class="tag">${esc(s.name)}</span>`).join("");
  return `<section class="card insights" aria-labelledby="ins-h">
    <h3 id="ins-h">What employers want</h3>
    <p class="sub">${sample ? "Sample summary, to show the layout" : `AI summary of ${fmtInt(ins.sampleSize)} listings`}</p>
    <p class="summary">${esc(ins.summary)}</p>
    ${types ? `<h3 style="font-size:15px;margin-bottom:10px">Kinds of role</h3><div class="job-types">${types}</div>` : ""}
    ${trends ? `<h3 style="font-size:15px;margin-bottom:6px">Worth knowing</h3><ul class="trends">${trends}</ul>` : ""}
    ${extra ? `<h3 style="font-size:15px;margin-bottom:8px">Other skills mentioned</h3><div class="tags">${extra}</div>` : ""}
    <p class="fine">${sample
      ? "Made-up sample text. With real data, Claude writes this summary from the ads once a week."
      : `Written by Claude (${esc(ins.model)}) on ${fmtDate(ins.generatedAt)}. Shares are rough estimates; check the listings.`}</p>
  </section>`;
}

function listingCard(j) {
  const salary = j.salary ? ` · ${fmtMoney(j.salary.min ?? j.salary.max)}${j.salary.max && j.salary.min !== j.salary.max ? `–${fmtMoney(j.salary.max)}` : ""}` : "";
  return `<article class="listing">
    <h4>${esc(j.title)}</h4>
    <p class="where">${esc(j.company ?? "")}${j.company && j.location ? " · " : ""}${esc(j.location ?? "")}${salary}</p>
    <p class="where">${fmtDate(j.created)}</p>
    ${j.skills?.length ? `<div class="tags">${j.skills.map((s) => `<span class="tag">${esc(s)}</span>`).join("")}</div>` : ""}
    <div class="listing-foot">
      <a class="view" href="${esc(safeUrl(j.url))}" target="_blank" rel="noopener nofollow">View ad<span class="visually-hidden">: ${esc(j.title)} (opens in a new tab)</span></a>
      <a class="adzuna-credit" href="https://www.adzuna.com.au" target="_blank" rel="noopener">Jobs by Adzuna</a>
    </div>
  </article>`;
}

// ---------- trend ----------
function trendCard(history) {
  if (!history?.length) return "";
  if (history.length < 2) {
    return `<section class="card"><h3>Demand over time</h3><p class="sub">Trends appear here after a few daily refreshes. First snapshot: ${fmtDate(history[0].date)}.</p></section>`;
  }
  const first = history[0];
  const last = history[history.length - 1];
  const rows = Object.entries(last.skills)
    .slice(0, 10)
    .map(([name, pct]) => {
      const before = first.skills[name];
      const delta = before == null ? null : Math.round((pct - before) * 10) / 10;
      const sign = delta > 0 ? "+" : "";
      return `<tr><td>${esc(name)}</td><td class="num">${pct}%</td><td class="num">${delta == null ? "new" : `${sign}${delta} pts`}</td></tr>`;
    })
    .join("");
  return `<div class="grid two">
    <section class="card" aria-labelledby="trend-h">
      <h3 id="trend-h">Matching listings over time</h3>
      <p class="sub">Daily count on Adzuna since ${fmtDate(first.date)}</p>
      <div class="chart" id="trend-chart"></div>
    </section>
    <section class="card" aria-labelledby="delta-h">
      <h3 id="delta-h">Skill demand change</h3>
      <p class="sub">Share of listings, latest vs ${fmtDate(first.date)}</p>
      <table class="delta"><thead><tr><th>Skill</th><th class="num">Now</th><th class="num">Change</th></tr></thead><tbody>${rows}</tbody></table>
    </section>
  </div>`;
}

function drawTrend(el, history) {
  const W = el.clientWidth || 480, H = 200, P = { t: 10, r: 12, b: 24, l: 44 };
  const xs = history.map((h) => Date.parse(h.date));
  const ys = history.map((h) => h.totalMatching);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const yMax = niceMax(Math.max(...ys));
  const X = (x) => P.l + ((x - x0) / (x1 - x0 || 1)) * (W - P.l - P.r);
  const Y = (y) => H - P.b - (y / yMax) * (H - P.t - P.b);
  const pts = history.map((h, i) => [X(xs[i]), Y(ys[i])]);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
  const ticks = [0, yMax / 2, yMax];

  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Matching listings per day, from ${fmtInt(ys[0])} to ${fmtInt(ys.at(-1))}">
    ${ticks.map((t) => `<line class="grid-line" x1="${P.l}" x2="${W - P.r}" y1="${Y(t)}" y2="${Y(t)}"/><text class="axis-text" x="${P.l - 8}" y="${Y(t) + 4}" text-anchor="end">${fmtInt(t)}</text>`).join("")}
    <text class="axis-text" x="${P.l}" y="${H - 6}">${fmtDate(history[0].date)}</text>
    <text class="axis-text" x="${W - P.r}" y="${H - 6}" text-anchor="end">${fmtDate(history.at(-1).date)}</text>
    <path class="area" d="${path}L${pts.at(-1)[0]},${Y(0)}L${pts[0][0]},${Y(0)}Z"/>
    <path class="line" d="${path}"/>
    <line class="crosshair" y1="${P.t}" y2="${H - P.b}" visibility="hidden"/>
    <circle class="dot" r="4" cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}"/>
    <rect x="${P.l}" y="0" width="${W - P.l - P.r}" height="${H}" fill="transparent"/>
  </svg>`;
  const svg = el.querySelector("svg");
  const cross = svg.querySelector(".crosshair");
  const dot = svg.querySelector(".dot");
  const reset = () => {
    cross.setAttribute("visibility", "hidden");
    dot.setAttribute("cx", pts.at(-1)[0]);
    dot.setAttribute("cy", pts.at(-1)[1]);
    hideTip();
  };
  svg.addEventListener("pointermove", (e) => {
    const r = svg.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * W;
    let i = 0;
    pts.forEach((p, j) => Math.abs(p[0] - mx) < Math.abs(pts[i][0] - mx) && (i = j));
    cross.setAttribute("x1", pts[i][0]);
    cross.setAttribute("x2", pts[i][0]);
    cross.setAttribute("visibility", "visible");
    dot.setAttribute("cx", pts[i][0]);
    dot.setAttribute("cy", pts[i][1]);
    showTip(`<strong>${fmtDate(history[i].date)}</strong>${fmtInt(ys[i])} matching listings`, e.clientX, e.clientY);
  });
  svg.addEventListener("pointerleave", reset);
}

function niceMax(v) {
  if (v <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= v);
}

// ---------- tooltip ----------
function showTip(html, x, y) {
  tooltip.innerHTML = html;
  tooltip.hidden = false;
  const { width, height } = tooltip.getBoundingClientRect();
  const left = Math.min(x + 14, window.innerWidth - width - 8);
  const top = y - height - 12 < 8 ? y + 16 : y - height - 12;
  tooltip.style.left = `${Math.max(8, left)}px`;
  tooltip.style.top = `${top}px`;
}
function hideTip() {
  tooltip.hidden = true;
}
function bindTooltips(root) {
  root.querySelectorAll("[data-tip]").forEach((el) => {
    el.addEventListener("pointermove", (e) => showTip(el.dataset.tip, e.clientX, e.clientY));
    el.addEventListener("pointerleave", hideTip);
    el.addEventListener("focus", () => {
      const r = el.getBoundingClientRect();
      showTip(el.dataset.tip, r.left + r.width / 2, r.top);
    });
    el.addEventListener("blur", hideTip);
  });
}

// ---------- boot ----------
(async function boot() {
  try {
    index = await getJson(`${DATA}index.json`);
  } catch {
    index = { keywords: [] };
  }
  const status = dataStatus(index);
  if (status.notice) {
    const b = $("#banner");
    b.hidden = false;
    b.dataset.kind = status.kind;
    b.textContent = status.notice;
  }
  const dateNote = $("#data-date");
  if (dateNote && status.date) {
    dateNote.textContent = status.kind === "sample"
      ? `Right now the page shows sample data built ${status.date}, because the daily refresh has not run yet.`
      : `The data on this page was last refreshed ${status.date}.`;
  }
  if (!CONFIG.workerUrl) {
    $("#q").setAttribute("aria-describedby", "search-hint");
    $("#search").insertAdjacentHTML("afterend", `<p id="search-hint" class="hint">Search covers the fields listed below.</p>`);
  }
  route();
})();
