// Builds the folder GitHub Pages publishes.
//
//   node pipeline/build-site.js            # site/ → _site/
//
// It copies site/ to _site/ and then makes sure _site/data/ holds something
// the page can show:
//   1. real data committed by the daily refresh (site/data/index.json), used as is;
//   2. otherwise sample data built from fixtures/sample-jobs.json, marked
//      `mock: true` so the page labels it as made-up sample data with its date.
// The sample is written only into _site/, never into site/data/, so it can
// never be committed by the refresh workflow or mixed into the real history.
import { cp, mkdir, readFile, rm } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { refresh } from "./refresh.js";

const ROOT = new URL("../", import.meta.url);

async function readIndex(dir) {
  try {
    const index = JSON.parse(await readFile(new URL("data/index.json", dir), "utf8"));
    return Array.isArray(index.keywords) && index.keywords.length > 0 ? index : null;
  } catch {
    return null;
  }
}

// srcDir and outDir are file URLs ending in "/".
export async function buildSite({ srcDir = new URL("site/", ROOT), outDir = new URL("_site/", ROOT), log = console } = {}) {
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  // data-mock/ is a local development folder (npm run refresh:mock); it is not published.
  await cp(srcDir, outDir, {
    recursive: true,
    filter: (src) => !/[\\/]data-mock([\\/]|$)/.test(src),
  });

  const index = await readIndex(outDir);
  if (index && !index.mock) {
    log.log(`Using the committed data snapshot from ${index.generatedAt} (${index.keywords.length} keywords).`);
    return { kind: "snapshot", generatedAt: index.generatedAt };
  }

  log.log("No real data snapshot yet: building sample data from fixtures/sample-jobs.json.");
  const dataDir = new URL("data/", outDir);
  await rm(dataDir, { recursive: true, force: true });
  await refresh({ mock: true, outDir: dataDir, log: quiet(log) });
  const sample = await readIndex(outDir);
  if (!sample) throw new Error("Sample data could not be built from fixtures/sample-jobs.json.");
  return { kind: "sample", generatedAt: sample.generatedAt };
}

const quiet = (log) => ({ log: () => {}, warn: log.warn.bind(log), error: log.error.bind(log) });

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  buildSite()
    .then(({ kind }) => console.log(`Built _site/ with ${kind} data.`))
    .catch((err) => {
      console.error(err.message ?? err);
      process.exit(1);
    });
}
