import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildSite } from "../pipeline/build-site.js";
import { refresh, MISSING_KEYS_MESSAGE } from "../pipeline/refresh.js";
import { dataStatus } from "../site/assets/status.js";

const ROOT = new URL("../", import.meta.url);
const silent = { log() {}, warn() {}, error() {} };
const dirUrl = (p) => pathToFileURL(p.endsWith("/") ? p : `${p}/`);
const readJson = async (p) => JSON.parse(await readFile(p, "utf8"));

// A copy of site/ without any data folders, as a fresh clone has.
async function freshSiteCopy() {
  const tmp = await mkdtemp(join(tmpdir(), "jkf-"));
  const src = join(tmp, "site");
  await cp(new URL("site/", ROOT), src, { recursive: true, filter: (p) => !/[\\/]data(-mock)?([\\/]|$)/.test(p) });
  return { tmp, src, out: join(tmp, "_site") };
}

test("first deploy with no data and no keys builds labelled sample data", async () => {
  const { tmp, src, out } = await freshSiteCopy();
  try {
    const result = await buildSite({ srcDir: dirUrl(src), outDir: dirUrl(out), log: silent });
    assert.equal(result.kind, "sample");
    const index = await readJson(join(out, "data/index.json"));
    assert.equal(index.mock, true);
    assert.equal(index.keywords.length, 6);
    for (const kw of index.keywords) {
      const record = await readJson(join(out, `data/${kw.slug}.json`));
      assert.equal(record.mock, true, `${kw.slug} is marked as sample`);
    }
    assert.ok((await readdir(out)).includes("index.html"));
    // Nothing is written back into the source folder, so the sample can never be committed.
    assert.ok(!(await readdir(src)).includes("data"));
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("a committed real snapshot is published unchanged", async () => {
  const { tmp, src, out } = await freshSiteCopy();
  try {
    await mkdir(join(src, "data"), { recursive: true });
    const snapshot = { generatedAt: "2026-12-01T19:00:00.000Z", keywords: [{ slug: "blockchain", label: "Blockchain" }] };
    await writeFile(join(src, "data/index.json"), JSON.stringify(snapshot));
    await writeFile(join(src, "data/blockchain.json"), '{"real":true}');
    const result = await buildSite({ srcDir: dirUrl(src), outDir: dirUrl(out), log: silent });
    assert.deepEqual(result, { kind: "snapshot", generatedAt: snapshot.generatedAt });
    assert.deepEqual(await readJson(join(out, "data/index.json")), snapshot);
    assert.deepEqual(await readJson(join(out, "data/blockchain.json")), { real: true });
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("development sample folder data-mock is not published", async () => {
  const { tmp, src, out } = await freshSiteCopy();
  try {
    await mkdir(join(src, "data-mock"), { recursive: true });
    await writeFile(join(src, "data-mock/index.json"), "{}");
    await buildSite({ srcDir: dirUrl(src), outDir: dirUrl(out), log: silent });
    assert.ok(!(await readdir(out)).includes("data-mock"));
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("real refresh refuses to run without Adzuna keys and says which keys", async () => {
  const tmp = await mkdtemp(join(tmpdir(), "jkf-"));
  try {
    await assert.rejects(
      refresh({ mock: false, outDir: dirUrl(tmp), env: {}, log: silent }),
      (err) => err.message === MISSING_KEYS_MESSAGE && /ADZUNA_APP_ID and ADZUNA_APP_KEY/.test(err.message),
    );
    // Only one key is still a refusal for the same reason.
    await assert.rejects(
      refresh({ mock: false, outDir: dirUrl(tmp), env: { ADZUNA_APP_ID: "x" }, log: silent }),
      (err) => err.message === MISSING_KEYS_MESSAGE,
    );
    assert.deepEqual(await readdir(tmp), [], "nothing written");
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("data status labels sample, stale and fresh data with its date", () => {
  const now = new Date("2026-12-10T00:00:00Z");
  const kw = [{ slug: "a" }];

  const sample = dataStatus({ mock: true, generatedAt: "2026-12-09T22:00:00Z", keywords: kw }, now);
  assert.equal(sample.kind, "sample");
  assert.match(sample.notice, /^Sample data, built 10 December 2026\./); // Sydney date
  assert.match(sample.notice, /made-up example job ads/);

  const stale = dataStatus({ generatedAt: "2026-12-01T19:00:00Z", keywords: kw }, now);
  assert.equal(stale.kind, "stale");
  assert.match(stale.notice, /^Snapshot from 2 December 2026\./);

  const fresh = dataStatus({ generatedAt: "2026-12-09T19:00:00Z", keywords: kw }, now);
  assert.deepEqual([fresh.kind, fresh.notice], ["fresh", ""]);

  assert.equal(dataStatus(null, now).kind, "empty");
  assert.equal(dataStatus({ keywords: [] }, now).kind, "empty");
});

test("page links work under the /job-keyword-finder/ subpath (no root-relative URLs)", async () => {
  const html = await readFile(new URL("site/index.html", ROOT), "utf8");
  const app = await readFile(new URL("site/assets/app.js", ROOT), "utf8");
  for (const [, attr, url] of html.matchAll(/\b(src|href)="([^"]*)"/g)) {
    assert.ok(!url.startsWith("/"), `${attr}="${url}" would break under a subpath`);
  }
  assert.ok(!/getJson\(`\//.test(app), "data is fetched with relative paths");
});

test("workflow: least privilege and no ${{ }} expressions inside run scripts", async () => {
  const yml = await readFile(new URL(".github/workflows/refresh-and-deploy.yml", ROOT), "utf8");
  assert.match(yml, /^permissions: \{\}$/m, "top-level permissions are empty");
  const lines = yml.split("\n");
  let inRun = false, runIndent = 0;
  for (const line of lines) {
    const indent = line.search(/\S/);
    if (inRun && line.trim() && indent <= runIndent) inRun = false;
    const m = line.match(/^(\s*)(- )?run: (.*)$/);
    if (m) {
      runIndent = m[1].length + (m[2] ? 2 : 0); // the run key's own indent
      assert.ok(!m[3].includes("${{"), `expression in run: ${line.trim()}`);
      inRun = m[3].trim() === "|";
      continue;
    }
    if (inRun) assert.ok(!line.includes("${{"), `expression in run script: ${line.trim()}`);
  }
  for (const uses of yml.matchAll(/uses: ([^\s]+)/g)) {
    assert.match(uses[1], /^actions\/[a-z-]+@v\d+$/, `${uses[1]} is an official action pinned to a major version`);
  }
});
