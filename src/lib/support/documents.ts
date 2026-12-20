import "server-only";
import { createHash } from "node:crypto";
import { Worker } from "node:worker_threads";
import { sourceKey, type FeedProgram } from "./feed";
import type { GrantEvidence } from "./grant-highlights";

export type Page = Omit<GrantEvidence, "quotes"> & { text: string; image?: Uint8Array };
type FileLink = { name: string; url: string };
type RawPage = Pick<Page, "text" | "image" | "page">;
const digest = (data: Uint8Array | string) => createHash("sha256").update(data).digest("hex");
const business = "https://www.bizinfo.go.kr";
const startup = "https://www.k-startup.go.kr";

export function announcement(p: FeedProgram) {
  const [site, no] = (p.attachmentKey || sourceKey(p.url)).split(":");
  if (!/^\d{1,15}$/.test(no)) return;
  if (site === "bizinfo") return business + "/sii/siia/selectSIIA200Detail.do?pblancId=PBLN_" + no.padStart(15, "0");
  if (site === "kstartup") return startup + "/web/contents/bizpbanc-ongoing.do?schM=view&pbancSn=" + no;
}

// Only official download routes are accepted. Temporary download tokens stay in memory.
export function attachments(html: string, origin: string) {
  const links: FileLink[] = [];
  let name = "";
  for (const m of html.matchAll(/<a\b[^>]{1,6000}>/gi)) {
    const a = m[0];
    const title = a.match(/\btitle=["']([^"']+)["']/i)?.[1] ?? "";
    if (/\[첨부파일\]/.test(title)) name = title.replace(/^.*?\[첨부파일\]\s*/, "");
    const path = a.match(/\bhref=["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g, "&");
    if (!path) continue;
    if (origin === business && /^\/cmm\/fms\/fileDown\.do\?/.test(path)) {
      name = title.replace(/^첨부파일\s*/, "").replace(/\s*다운로드$/, "");
    } else if (origin !== startup || !/^\/afile\/fileDownload\/[a-z0-9_-]+$/i.test(path)) continue;
    if (/\.(?:pdf|hwpx?)$/i.test(name) && !/개인정보|동의서|제출서식|신청서|사업계획서|작성예시|확약서|신청양식/.test(name.replace(/\s/g,""))) {
      links.push({ name: name.slice(-180), url: origin + path });
    }
    name = "";
  }
  const score = (f: FileLink) => /공고|요강/.test(f.name) ? 0 : /지침|운영|안내/.test(f.name) ? 1 : 2;
  return links.sort((a,b) => score(a)-score(b)).slice(0, 3);
}

async function read(url: string, limit: number, signal: AbortSignal, referer?: string) {
  const response = await fetch(url, {
    cache:"no-store", redirect:"error", signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    headers: referer ? { Referer: referer } : {},
  });
  if (!response.ok || !response.body) throw Error("source unavailable");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) return Buffer.concat(chunks);
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); throw Error("size limit"); }
    chunks.push(value);
  }
}

async function download(p: FeedProgram, signal: AbortSignal) {
  const url = announcement(p);
  if (!url) return [];
  const html = (await read(url, 2_500_000, signal)).toString("utf8");
  if (!/<html/i.test(html)) throw Error("invalid notice");
  const files: {file:string; bytes:Buffer; hash:string; format:string}[] = [];
  for (const link of attachments(html, new URL(url).origin)) {
    const bytes = await read(link.url, 10_000_000, signal, url);
    const header = bytes.subarray(0,4).toString("hex");
    const format = ({ "25504446":"pdf", "504b0304":"hwpx", "d0cf11e0":"hwp" } as Record<string,string>)[header];
    if (!format) throw Error("invalid file");
    const hash = digest(bytes);
    if (!files.some(f => f.hash === hash)) files.push({file:link.name, bytes, hash, format});
  }
  return files;
}

export async function parseDocument(bytes: Uint8Array, format: string, signal: AbortSignal, page = 0) {
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(18000)]);
  timeout.throwIfAborted();
  // This is a Node worker shipped with outputFileTracingIncludes, not a browser bundle.
  const entry = process.getBuiltinModule("node:path").resolve(process.cwd(), "scripts/grant-pages.mjs");
  const worker = new Worker(entry, {
    workerData:{bytes, format, page}, env:{}, resourceLimits:{maxOldGenerationSizeMb:230},
    execArgv: [], stdout:true, stderr:true,
  });
  worker.stdout.resume();
  worker.stderr.resume();
  try {
    return await new Promise<RawPage[]>((resolve,reject) => {
      worker.once("message", resolve);
      worker.once("error", reject);
      worker.once("exit", () => reject(Error("parser stopped")));
      timeout.addEventListener("abort", () => reject(Error("parser timeout")), {once:true});
    });
  } finally { await worker.terminate(); }
}

export async function renderEvidence(p: FeedProgram, evidence: GrantEvidence, signal: AbortSignal) {
  const files = await download(p, signal);
  const f = files.find(f => f.hash === evidence.hash);
  if (!f) return;
  const [sheet] = await parseDocument(f.bytes, f.format, signal, evidence.page);
  return sheet?.image;
}

export async function checkDocuments(items: FeedProgram[], day: string, signal: AbortSignal) {
  const pages = new Map<number,Page[]>();
  const queue = items.filter(p => (!p.end || p.end.slice(0,8) >= day) && announcement(p))
    .sort((a,b) => Number(!a.pendingSince) - Number(!b.pendingSince)
      || (a.documents?.checked ?? "").localeCompare(b.documents?.checked ?? ""));
  let cursor = 0, checked = 0, failed = 0, changed = 0;
  async function check() {
    while (cursor < queue.length && !signal.aborted) {
      const p = queue[cursor++];
      try {
        const files = await download(p, signal);
        const fingerprint = digest(files.map(f=>f.hash).sort().join(","));
        const modified = p.documents?.digest !== fingerprint && (!!files.length || !!p.documents);
        if (modified) {
          delete p.highlights;
          p.pendingSince ??= day;
          changed++;
        }
        if (p.pendingSince && files.length) {
          const all: Page[] = [];
          for (const f of files) {
            const parsed = await parseDocument(f.bytes, f.format, signal);
            if (!parsed.length) throw Error("empty file");
            for (const entry of parsed) all.push({ ...entry, file:f.file, hash:f.hash });
          }
          pages.set(p.id, selectPages(all));
        }
        p.documents = { digest:fingerprint, checked:day };
        checked++;
      } catch {
        failed++;
        // An unreadable replacement must be retried even after a successful body-only pass.
        if (p.pendingSince) delete p.documents;
      }
    }
  }
  await Promise.all([check(),check(),check()]);
  // If the time window closed before checking a pending attachment, leave it queued.
  const deferred = new Set(queue.slice(cursor).map(p=>p.id));
  return { pages, deferred, report:{ ok:checked === queue.length, count:checked, changed, failed, pending:queue.length-checked } };
}

export function selectPages(pages: Page[]) {
  const score = (p: Page) => (p.page <= 2 ? 2 : 0) +
    (p.text.match(/지원규모|지원금|지원\s*내용|신청\s*(?:자격|대상)|자부담|기업부담|민간부담|지원한도|지원\s*대상|사업비|기업당|만원|만 원|지원율/g)?.length ?? 0);
  const selected = [];
  let length = 0, scans = 0;
  for (const p of pages.sort((a,b)=>score(b)-score(a))) {
    if (p.image && scans++ >= 3) continue;
    if (!p.image && !p.text) continue;
    if (length + p.text.length > 12500) continue;
    selected.push(p);
    length += p.text.length;
    if (selected.length === 12) break;
  }
  return selected;
}
