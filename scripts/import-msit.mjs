// node --experimental-strip-types --env-file=.env.local scripts/import-msit.mjs
import { msitPage } from "../src/lib/support/msit-page.ts";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

const cache = ".data/msit-pages";
await mkdir(cache, { recursive: true });

async function fetchPage(page) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await msitPage(page, AbortSignal.timeout(15000));
    } catch {
      if (attempt === 3) throw Error("MSIT page failed: " + page);
      await wait(attempt * 1000);
    }
  }
}

const head = await fetchPage(1);
const pages = Math.ceil(head.total / 10);
const rows = [...head.records];
const prefix = cache + "/" + head.total + "-" + head.records[0][0] + "-";
async function load(page) {
  const file = prefix + page + ".json";
  const cached = await readFile(file, "utf8").catch(() => null);
  if (cached) return JSON.parse(cached);
  const value = await fetchPage(page);
  if (value.total !== head.total) throw Error("MSIT listing changed during import");
  await writeFile(file, JSON.stringify(value.records));
  return value.records;
}

for (let page = 2; page <= pages; page += 3) {
  const batch = Array.from({ length: Math.min(3, pages - page + 1) }, (_, i) => page + i);
  rows.push(...(await Promise.all(batch.map(load))).flat());
  if (page % 60 === 2) console.log("Read", rows.length, "of", head.total);
  await wait(140);
}
const unique = new Set(rows.map(row => row[0]));
console.log("MSIT", rows.length, "unique", unique.size);
if (unique.size !== head.total) throw Error("MSIT incomplete archive");
await writeFile("src/lib/support/msit-archive.json", "[\n" + rows.map(r => JSON.stringify(r)).join(",\n") + "\n]\n");
