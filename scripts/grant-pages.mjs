// Run document parsers outside the Next.js request thread. No URL or credentials are accepted.
import { workerData, parentPort } from "node:worker_threads";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";

const require = createRequire(import.meta.url);
const { bytes, format, page } = workerData;
const font = process.cwd() + "/assets/fonts/Pretendard-Regular.ttf";
GlobalFonts.registerFromPath(font, "Pretendard");
const pages = [];
const clean = s => s.replace(/\s+/g, " ").trim().slice(0, 7000);

async function pdf() {
  const engine = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const root = dirname(require.resolve("pdfjs-dist/package.json"));
  const task = engine.getDocument({data: bytes, isEvalSupported: false, useSystemFonts: true,
    cMapUrl: root + "/cmaps/", cMapPacked: true, standardFontDataUrl: root + "/standard_fonts/",
    wasmUrl: root + "/wasm/", maxImageSize: 16000000, verbosity: 0});
  const doc = await task.promise;
  let scans = 0;
  for (let n = page || 1; n <= Math.min(doc.numPages, 60); n++) {
    const sheet = await doc.getPage(n);
    // Fonts in Korean notices often put every number in a second PDF text run.
    const lines = [];
    const parts = (await sheet.getTextContent()).items.filter(t => t.str?.trim())
      .sort((a,b) => b.transform[5] - a.transform[5]);
    for (const part of parts) {
      const y = part.transform[5];
      if (!lines.length || lines.at(-1).y - y > 3) lines.push({y, parts:[]});
      lines.at(-1).parts.push(part);
    }
    const text = clean(lines.map(l => l.parts.sort((a,b) => a.transform[4] - b.transform[4])
      .map(t => t.str).join(" ")).join(" "));
    const entry = { page:n, text };
    if (page || (text.length < 45 && scans++ < 3)) {
      const bounds = sheet.getViewport({ scale:1 });
      const scale = (page ? 1850 : 1300) / Math.max(bounds.width, bounds.height);
      const viewport = sheet.getViewport({ scale });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await sheet.render({ canvasContext:canvas.getContext("2d"), viewport }).promise;
      entry.image = canvas.toBuffer("image/jpeg", 88);
    }
    pages.push(entry);
    sheet.cleanup();
    if (page) break;
  }
  await task.destroy();
}

async function hangul() {
  const { initSync, HwpDocument } = await import("@rhwp/core");
  initSync({ module:readFileSync(dirname(require.resolve("@rhwp/core")) + "/rhwp_bg.wasm") });
  const doc = new HwpDocument(bytes);
  try {
    for (let n = page || 1; n <= Math.min(doc.pageCount(), 60); n++) {
      const text = clean(JSON.parse(doc.getPageText(n-1)));
      const entry = { page:n, text };
      if (page || (text.length < 45 && pages.filter(p => p.image).length < 3)) {
        let svg = doc.renderPageSvg(n-1);
        if (svg.length > 12000000 || /<!DOCTYPE|<!ENTITY|@import|(?:href|src)\s*=\s*["'](?!#|data:image\/(?:png|jpeg|gif|webp);base64,)|url\(\s*[^#]/i.test(svg)) throw Error("Unsupported embedded content");
        svg = svg.replace(/font-family="[^"]+"/g, 'font-family="Pretendard"');
        const image = await loadImage(Buffer.from(svg));
        const scale = (page ? 1850 : 1300) / Math.max(image.width, image.height);
        const canvas = createCanvas(Math.ceil(image.width * scale), Math.ceil(image.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "white";
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(image,0,0,canvas.width,canvas.height);
        entry.image = canvas.toBuffer("image/jpeg", 90);
      }
      pages.push(entry);
      if (page) break;
    }
  } finally { doc.free(); }
}

await (format === "pdf" ? pdf() : hangul());
parentPort.postMessage(pages);
