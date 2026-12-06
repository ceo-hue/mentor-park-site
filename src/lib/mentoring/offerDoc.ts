import { videoImage } from "./profileData";
import type { Mentor } from "@/content/mentors";
import { specialties } from "@/content/site";
import type { InstitutionRecord } from "@/content/mentor-profile";
import { DOW, dayLabel, parseDays, type Offer, type OfferData } from "./offer";

/**
 * 제안서 문서 (A4): [제안 내용] 탭 + 멘토마다 [멘토 프로필] 탭.
 * 디자인은 처음 만든 PDF(일정 제안·멘토 프로필)와 같고, 값만 제안서 데이터와 사이트 프로필에서 가져온다.
 * 프로필에는 생년월일·집 주소·서명을 넣지 않는다.
 */
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
const br = (s: string) => esc(s).replace(/\n/g, "<br />");
const ANGLES = [32, 88, 192, 140];

const CSS = `
  :root {
    --ink: #0a0f1c; --mute: #56607a; --line: rgb(10 15 28 / 0.1);
    --planet: #4289d8; --planet-ink: #215a98; --soft: #9cc4ff; --violet: #7454f0; --teal: #1595ad;
    --sky0: #f6f8ff; --sky1: #e6edfd; --blue: #2f62c4;
    --grad: linear-gradient(100deg, #1f4f9a 0%, #3a74e0 30%, #7454f0 58%, #1595ad 88%);
  }
  @page { size: A4; margin: 12mm 13mm 13mm; }
  @page { @bottom-right { content: counter(page) " / " counter(pages); font: 500 7.5pt "IBM Plex Mono", monospace; color: #8a93a8; } }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0; }
  body { font-family: "Pretendard Variable", Pretendard, system-ui, sans-serif; color: var(--ink); font-size: 9pt; line-height: 1.5; background: #fff; }
  .mono { font-family: "IBM Plex Mono", monospace; }
  .grad { color: var(--blue); }
  .kicker { font: 600 7pt "IBM Plex Mono", monospace; letter-spacing: .18em; color: var(--planet-ink); text-transform: uppercase; margin: 0 0 2.2mm; }
  h2.sec { display: flex; align-items: center; gap: 3mm; font-size: 13pt; font-weight: 900; letter-spacing: -.02em; margin: 0 0 3.2mm; color: var(--blue); }
  h2.sec::after { content: ""; flex: 1; height: 1.2mm; border-radius: 99px; background: var(--grad); opacity: .85; }
  .top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 3mm; }
  .logo { display: inline-flex; align-items: flex-start; gap: 1.4mm; height: 9.5mm; }
  .logo img { height: 100%; width: auto; display: block; }
  .logo img:first-child { height: 8.1mm; margin-top: .25mm; }
  .doc-tag { font: 600 7pt "IBM Plex Mono", monospace; letter-spacing: .2em; color: var(--mute); text-align: right; line-height: 1.6; margin: 0; }
  .holo { position: relative; height: 22mm; border-radius: 5mm 5mm 0 0; overflow: hidden;
    background: conic-gradient(from var(--a, 88deg) at 68% 54%, #c6d6ff, #f3d3ff, #d2fff1, #fff3c4, #c6d6ff); }
  .holo::after { content: ""; position: absolute; inset: 0; opacity: .4; background-image: radial-gradient(rgb(10 15 28 / .16) .9px, transparent 1.1px); background-size: 7px 7px; }
  .holo b { position: absolute; left: 6mm; bottom: 2mm; font: 400 36pt/0.85 Anton, sans-serif; color: rgb(255 255 255 / .94); filter: drop-shadow(0 6px 14px rgb(40 80 160 / .25)); }
  .page-break { break-before: page; }
  .card { border: 1px solid var(--line); border-radius: 3.6mm; padding: 3.6mm 4mm; }
  .mini-h { font: 600 6.8pt "IBM Plex Mono", monospace; letter-spacing: .16em; color: var(--planet-ink); margin: 0 0 2mm; }
  table.t { width: 100%; border-collapse: collapse; font-size: 7.8pt; }
  table.t th { text-align: left; font: 600 6.6pt "IBM Plex Mono", monospace; color: var(--mute); letter-spacing: .08em; padding: 0 0 1.2mm; border-bottom: 1.5px solid var(--ink); }
  table.t td { padding: 1.5mm 0; border-bottom: 1px solid var(--line); vertical-align: top; }
  dl.info { margin: 0; display: grid; grid-template-columns: 17mm 1fr; row-gap: 1.4mm; column-gap: 3mm; font-size: 8.4pt; align-content: center; }
  dl.info dt { font: 600 6.8pt "IBM Plex Mono", monospace; letter-spacing: .1em; color: var(--mute); padding-top: .8mm; }
  dl.info dd { margin: 0; font-weight: 700; word-break: break-all; }

  /* ---------- 제안 내용 ---------- */
  .hero { border: 1px solid var(--line); border-top: 0; border-radius: 0 0 5mm 5mm; padding: 5mm 6mm; display: grid; grid-template-columns: 1.25fr 1fr; gap: 6mm; align-items: center; }
  .hero h1 { margin: 0; font-size: 19pt; font-weight: 900; letter-spacing: -.03em; line-height: 1.2; }
  .hero h1 em { font-style: normal; color: var(--blue); }
  .hero p.lead { margin: 2.4mm 0 0; color: var(--mute); font-size: 8.6pt; line-height: 1.6; }
  .facts { display: grid; gap: 2.6mm; margin: 4mm 0 5mm; }
  .fact { border-radius: 3.4mm; background: var(--sky0); border: 1px solid var(--line); padding: 2.8mm 3.6mm; }
  .fact b { display: block; font: 400 19pt/1 Anton, sans-serif; color: var(--blue); }
  .fact b small { font: 700 8pt Pretendard, sans-serif; color: var(--mute); margin-left: .8mm; }
  .fact span { display: block; margin-top: 1.2mm; font-size: 7.6pt; color: var(--mute); font-weight: 600; }
  .deck { display: grid; gap: 2mm; margin: 0 0 5mm; }
  .slide { border: 1px solid var(--line); border-radius: 2.6mm; padding: 2.4mm 2.8mm; background: #fff; box-shadow: 0 8px 16px -14px rgb(30 60 130 / .5); }
  .slide .n { font: 600 6.6pt "IBM Plex Mono", monospace; color: var(--mute); display: flex; justify-content: space-between; align-items: center; }
  .slide .n::after { content: ""; width: 7mm; height: 1.2mm; border-radius: 99px; background: rgb(66 137 216 / .7); }
  .slide h4 { margin: 1.4mm 0 0; font-size: 8.8pt; font-weight: 900; }
  .slide p { margin: .6mm 0 0; font-size: 6.9pt; color: var(--mute); line-height: 1.4; }
  .plans { display: grid; gap: 3mm; }
  .plan { border: 1px solid var(--line); border-radius: 4mm; overflow: hidden; display: flex; flex-direction: column; break-inside: avoid; }
  .plan .band { height: 13mm; position: relative; background: conic-gradient(from var(--a) at 65% 54%, #c6d6ff, #f3d3ff, #d2fff1, #fff3c4, #c6d6ff); }
  .plan .band::after { content: ""; position: absolute; inset: 0; opacity: .35; background-image: radial-gradient(rgb(10 15 28 / .16) .9px, transparent 1.1px); background-size: 7px 7px; }
  .plan .band b { position: absolute; left: 3.6mm; bottom: 1mm; font: 400 22pt/1 Anton, sans-serif; color: rgb(255 255 255 / .96); filter: drop-shadow(0 4px 8px rgb(40 80 160 / .28)); letter-spacing: .02em; }
  .plan .band span { position: absolute; right: 3mm; top: 2.4mm; font-size: 6.8pt; font-weight: 800; color: #fff; background: rgb(33 90 152 / .9); border-radius: 99px; padding: .5mm 2.2mm; }
  .plan .body { padding: 3.2mm 3.8mm 3.6mm; flex: 1; display: flex; flex-direction: column; }
  .plan h3 { margin: 0; font-size: 11pt; font-weight: 900; color: var(--blue); }
  .plan .sub { margin: .6mm 0 0; font-size: 8pt; font-weight: 700; }
  .plan dl { margin: 2.6mm 0 0; display: grid; grid-template-columns: 15mm 1fr; row-gap: 1mm; font-size: 7.8pt; }
  .plan dt { font: 600 6.5pt "IBM Plex Mono", monospace; color: var(--mute); padding-top: .6mm; letter-spacing: .06em; }
  .plan dd { margin: 0; font-weight: 700; }
  .pc { margin: 2.6mm 0 0; padding: 0; list-style: none; font-size: 7.5pt; line-height: 1.45; }
  .pc li { position: relative; padding-left: 3.2mm; margin-top: .7mm; }
  .pc li::before { position: absolute; left: 0; top: 0; font-weight: 900; }
  .pc .g::before { content: "+"; color: var(--planet); }
  .pc .w::before { content: "–"; color: #c0782f; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; }
  .cal-head, .cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 1.2mm; }
  .cal-head div { text-align: center; font: 600 7pt "IBM Plex Mono", monospace; color: var(--mute); padding-bottom: 1mm; }
  .cal-head .sun, .cd.sun span { color: #c95b5b; }
  .cal-head .sat, .cd.sat span { color: #4a6fb5; }
  .cd { height: 11.5mm; border-radius: 2mm; background: var(--sky0); position: relative; padding: 1.2mm 1.6mm; }
  .cd.empty { background: transparent; }
  .cd span { font: 600 8pt "IBM Plex Mono", monospace; color: #8a93a8; }
  .cd.ok { background: linear-gradient(135deg, #3a74e0, #5a63e6); box-shadow: 0 6px 12px -8px rgb(58 116 224 / .8); }
  .cd.ok span { color: #fff; }
  .cd.ok i { position: absolute; left: 1.6mm; bottom: 1mm; font-style: normal; font-size: 6.4pt; font-weight: 800; color: rgb(255 255 255 / .9); }
  .legend { margin: 2.4mm 0 0; display: flex; gap: 4mm; font-size: 7.2pt; color: var(--mute); }
  .legend span::before { content: ""; display: inline-block; width: 2.6mm; height: 2.6mm; border-radius: .8mm; margin-right: 1.2mm; vertical-align: -.3mm; background: var(--sky0); border: 1px solid var(--line); }
  .legend span.ok::before { background: #3a74e0; border-color: #3a74e0; }
  .dates { margin: 3mm 0 0; display: flex; flex-wrap: wrap; gap: 1.4mm; }
  .dates b { font-size: 7.6pt; font-weight: 800; color: var(--planet-ink); border: 1px solid rgb(33 90 152 / .25); background: #fff; border-radius: 99px; padding: .6mm 2.4mm; }
  table.t td.tm { font: 600 7pt "IBM Plex Mono", monospace; color: var(--blue); width: 15mm; }
  table.t td.ln { text-align: right; color: var(--mute); white-space: nowrap; }
  .plan-row td { padding: 2mm 0; }
  .tag { display: inline-block; font-size: 7pt; font-weight: 800; color: #fff; border-radius: 99px; padding: .4mm 2.2mm; background: var(--blue); }
  .chip { display: inline-block; margin: .5mm 1mm .5mm 0; font-size: 7.4pt; font-weight: 700; border: 1px solid var(--line); border-radius: 99px; padding: .3mm 2mm; background: var(--sky0); }
  .chip.alt { background: #fff; color: var(--mute); }
  .note { font-size: 7.4pt; color: var(--mute); margin: 2.4mm 0 0; }
  .reply { margin-top: 5mm; border-radius: 4mm; border: 1.5px solid var(--blue); padding: 4mm 5mm; background: linear-gradient(180deg, #f3f7ff, #fff); break-inside: avoid; }
  .reply h3 { margin: 0; font-size: 11pt; font-weight: 900; color: var(--blue); }
  .reply p { margin: 1.2mm 0 0; font-size: 8pt; color: var(--mute); }
  .reply-grid { margin-top: 3mm; display: grid; grid-template-columns: 1fr 1.6fr; gap: 5mm; }
  .boxes { display: flex; flex-wrap: wrap; gap: 1.6mm 3.2mm; font-size: 8.2pt; font-weight: 700; }
  .boxes label::before { content: ""; display: inline-block; width: 3.2mm; height: 3.2mm; border: 1.3px solid var(--ink); border-radius: .7mm; margin-right: 1.4mm; vertical-align: -.5mm; }
  .contact { margin-top: 3mm; font-size: 8pt; display: flex; gap: 5mm; flex-wrap: wrap; }
  .contact b { font-weight: 800; }

  /* ---------- 멘토 프로필 ---------- */
  .profile .holo { height: 18mm; }
  .profile .holo b { font-size: 34pt; }
  .who { border: 1px solid var(--line); border-top: 0; border-radius: 0 0 5mm 5mm; padding: 4.6mm 6mm 4.8mm; display: grid; grid-template-columns: 30mm 1.05fr 0.95fr; gap: 5mm; align-items: center; }
  .photo { width: 30mm; height: 40mm; border-radius: 3mm; overflow: hidden; background: var(--sky1); box-shadow: 0 6px 16px -10px rgb(20 40 90 / .45); }
  .photo img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 22%; display: block; }
  .name { font-size: 22pt; font-weight: 900; letter-spacing: -.03em; line-height: 1.05; margin: 0; }
  .name small { font: 500 8.5pt "IBM Plex Mono", monospace; color: var(--mute); letter-spacing: .06em; margin-left: 2.5mm; }
  .role { margin: 1.6mm 0 0; font-size: 10.4pt; font-weight: 800; color: var(--planet-ink); }
  .intro { margin: 2.4mm 0 0; color: var(--mute); font-size: 8.2pt; line-height: 1.6; }
  .profile dl.info { grid-template-columns: 16mm 1fr; row-gap: 1.25mm; font-size: 8.3pt; }
  .profile dl.info dd { font-weight: 600; }
  .fields { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2.6mm; margin-bottom: 3mm; }
  .field { border: 1px solid var(--line); border-radius: 4mm; overflow: hidden; }
  .field .band { height: 7mm; position: relative; background: conic-gradient(from var(--a) at 65% 54%, #c6d6ff, #f3d3ff, #d2fff1, #fff3c4, #c6d6ff); }
  .field .band::after { content: ""; position: absolute; inset: 0; opacity: .35; background-image: radial-gradient(rgb(10 15 28 / .16) .9px, transparent 1.1px); background-size: 7px 7px; }
  .field .band b { position: absolute; left: 3.2mm; bottom: .6mm; font: 400 14pt/1 Anton, sans-serif; color: rgb(255 255 255 / .95); filter: drop-shadow(0 4px 8px rgb(40 80 160 / .25)); }
  .field .body { padding: 2.4mm 3.2mm 2.8mm; }
  .field h4 { margin: 0; font-size: 9.8pt; font-weight: 900; }
  .field p { margin: .8mm 0 0; font-size: 8pt; color: var(--planet-ink); font-weight: 700; }
  .field ul { margin: 1.4mm 0 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 1.2mm; }
  .field li { font-size: 6.6pt; font-weight: 600; border: 1px solid var(--line); border-radius: 99px; padding: .5mm 2mm; color: var(--ink); }
  .ptwo { display: grid; grid-template-columns: 1fr 1.12fr; gap: 4mm; }
  .ptwo .card { padding: 3.2mm 3.8mm; border-radius: 3.4mm; }
  .ptwo .card + .card { margin-top: 2.6mm; }
  .ptwo .mini-h { margin-bottom: 1.6mm; }
  .startups { display: grid; gap: 1.6mm; }
  .su { position: relative; border-radius: 2.4mm; background: var(--sky0); padding: 1.8mm 3mm 1.8mm 4.2mm; overflow: hidden; }
  .su::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 1.3mm; background: #c9d6ee; }
  .su.main::before { background: linear-gradient(180deg, #3a74e0, #7454f0, #1595ad); }
  .su .p { font: 500 6.8pt "IBM Plex Mono", monospace; color: var(--mute); }
  .su .o { font-size: 9.6pt; font-weight: 900; }
  .su .o span { font-size: 8pt; font-weight: 700; color: var(--planet-ink); margin-left: 1.6mm; }
  .su.main .o { font-size: 11pt; }
  table.pt { width: 100%; border-collapse: collapse; font-size: 7.6pt; }
  table.pt td { padding: 1.05mm 0; border-bottom: 1px solid var(--line); vertical-align: top; }
  table.pt tr:last-child td { border-bottom: 0; }
  table.pt td.p { font: 500 6.5pt/1.55 "IBM Plex Mono", monospace; color: var(--mute); width: 1%; white-space: pre; padding-right: 3mm; }
  table.pt td.o b { font-weight: 800; }
  table.pt td.o span { color: var(--mute); }
  table.pt td.r { text-align: right; font-weight: 700; color: var(--planet-ink); white-space: nowrap; padding-left: 2mm; }
  .videos-sec { break-inside: avoid; }
  .videos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3.4mm; }
  .video { display: block; color: inherit; text-decoration: none; border: 1px solid var(--line); border-radius: 3.6mm; overflow: hidden; background: #fff; box-shadow: 0 10px 22px -16px rgb(30 60 130 / .45); }
  .thumb { position: relative; aspect-ratio: 16 / 9; background: var(--sky1); overflow: hidden; }
  .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .thumb::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 55%, rgb(10 15 28 / .45)); }
  .play { position: absolute; left: 50%; top: 50%; width: 10mm; height: 10mm; margin: -5mm 0 0 -5mm; border-radius: 50%; z-index: 1; background: rgb(255 255 255 / .92); box-shadow: 0 4px 14px rgb(10 15 28 / .35); }
  .play::before { content: ""; position: absolute; left: 4mm; top: 3mm; border-style: solid; border-width: 2mm 0 2mm 3.2mm; border-color: transparent transparent transparent var(--planet); }
  .ch { position: absolute; left: 2.4mm; bottom: 2mm; z-index: 1; font-size: 7pt; font-weight: 800; color: #fff; background: rgb(33 90 152 / .92); border-radius: 99px; padding: .7mm 2.4mm; }
  .vbody { padding: 2.8mm 3.4mm 3.2mm; border-top: 3px solid; border-image: var(--grad) 1; }
  .vnote { margin: 0; font-size: 6.6pt; color: var(--mute); }
  .video h4 { margin: .8mm 0 0; font-size: 9.4pt; font-weight: 900; line-height: 1.35; }
  .vlink { margin: 1.4mm 0 0; font-size: 6.2pt; color: var(--planet-ink); word-break: break-all; }
  .records { column-count: 2; column-gap: 7mm; column-rule: 1px solid var(--line); }
  .rec-block + .rec-block { margin-top: 4mm; }
  .rec-title { display: flex; align-items: center; gap: 2mm; font-size: 11pt; font-weight: 900; margin: 0 0 1.5mm; padding-bottom: 1.6mm; border-bottom: 1.5px solid var(--ink); break-after: avoid; }
  .rec-count { margin-left: auto; font: 500 7pt "IBM Plex Mono", monospace; color: var(--mute); }
  .dot { width: 2.4mm; height: 2.4mm; border-radius: 50%; display: inline-block; }
  .dot.mentoring { background: var(--planet); } .dot.lecture { background: var(--violet); }
  .rec-year { display: grid; grid-template-columns: 11mm 1fr; gap: 2mm; padding: 1.6mm 0; border-bottom: 1px solid var(--line); break-inside: avoid; }
  .rec-y { margin: 0; font: 400 13pt/1.05 Anton, sans-serif; color: var(--planet); } .rec-y.word { font: 800 8pt/1.4 Pretendard, sans-serif; }
  .rec-year ul { margin: 0; padding: 0; list-style: none; }
  .rec-year li { display: grid; grid-template-columns: 15mm 1fr; gap: 1.5mm; font-size: 7.5pt; line-height: 1.42; padding: .45mm 0; }
  .rec-d { font: 500 6.4pt/1.7 "IBM Plex Mono", monospace; color: var(--mute); }
  .rec-b b { font-weight: 800; }
  .rec-b em { font-style: normal; font-weight: 700; margin-left: 1.4mm; font-size: 6.9pt; }
  .rec-b em.mentoring { color: var(--planet-ink); } .rec-b em.lecture { color: #5b3fd6; }

  /* ---------- 화면: 탭 + 종이 ---------- */
  .tabs { position: sticky; top: 0; z-index: 5; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 10px 16px; background: rgb(255 255 255 / .92); backdrop-filter: blur(8px); border-bottom: 1px solid var(--line); }
  .tabs .brand { font: 600 11px "IBM Plex Mono", monospace; letter-spacing: .14em; color: var(--mute); margin-right: 8px; }
  .tabs button { font: inherit; font-size: 14px; font-weight: 800; border: 0; cursor: pointer; border-radius: 12px; padding: 9px 14px; background: var(--sky0); color: var(--ink); }
  .tabs button[aria-selected="true"] { background: var(--ink); color: #fff; }
  .tabs .print { margin-left: auto; background: var(--grad); color: #fff; }
  .sheet[hidden] { display: none !important; }
  @media screen {
    body { background: #e9edf6; }
    .sheet { width: 210mm; max-width: 100%; margin: 10mm auto; background: #fff; padding: 12mm 13mm 13mm; box-shadow: 0 10px 40px -20px rgb(20 40 90 / .35); }
    .page-break { height: 0; margin: 8mm -13mm; border-top: 1px dashed rgb(10 15 28 / .15); }
  }
  @media screen and (max-width: 820px) {
    .sheet { padding: 6mm 5mm; margin: 4mm auto; }
    .hero, .two, .ptwo, .who, .reply-grid { grid-template-columns: 1fr !important; }
    .plans, .fields, .videos { grid-template-columns: 1fr !important; }
    .deck, .facts { grid-template-columns: repeat(2, 1fr) !important; }
    .records { column-count: 1; }
    .page-break { margin: 6mm -5mm; }
  }
  @media print { .tabs { display: none; } }
`;

const logo = `<span class="logo"><img src="/brand/symbol.svg" alt="" /><img src="/brand/wordmark-ko.svg" alt="온에어플래닛" /></span>`;

function calendar(year: number, month: number, available: number[]) {
  const first = new Date(year, month - 1, 1).getDay();
  const days = new Date(year, month, 0).getDate();
  const cells: string[] = [];
  for (let i = 0; i < first; i++) cells.push(`<div class="cd empty"></div>`);
  for (let d = 1; d <= days; d++) {
    const dow = new Date(year, month - 1, d).getDay();
    const ok = available.includes(d);
    cells.push(`<div class="cd${ok ? " ok" : ""}${dow === 0 ? " sun" : dow === 6 ? " sat" : ""}"><span>${d}</span>${ok ? "<i>가능</i>" : ""}</div>`);
  }
  return `<div class="cal"><div class="cal-head">${DOW.map((w, i) => `<div class="${i === 0 ? "sun" : i === 6 ? "sat" : ""}">${w}</div>`).join("")}</div><div class="cal-grid">${cells.join("")}</div></div>`;
}

/** 제안 내용 한 장 */
export function proposalSheet(d: OfferData, mentor: Mentor) {
  const { year, month } = d;
  const label = (n: number) => dayLabel(year, month, n);
  const available = [...d.available].sort((a, b) => a - b);
  const plans = d.plans.filter((p) => p.name.trim());
  const deck = d.deck.filter((s) => s.t.trim() || s.d.trim());
  const facts = d.facts.filter((f) => f.num.trim() || f.label.trim());
  const info = [{ label: "멘토", value: `${mentor.name} · ${mentor.title.split("·")[0].trim()}` }, ...d.info.filter((r) => r.label.trim() && r.value.trim())];
  const tables = d.tables.map((t) => ({ ...t, rows: t.rows.filter((r) => r.time.trim() || r.what.trim()) })).filter((t) => t.rows.length);
  const placed = plans.filter((p) => p.setA.trim() || p.setB.trim());
  const hasSchedule = available.length > 0 || tables.length > 0 || placed.length > 0;
  const cols = (n: number) => `grid-template-columns: repeat(${Math.max(n, 1)}, 1fr)`;
  const days = (text: string, alt = false) => parseDays(text, year, month).map((n) => `<span class="chip${alt ? " alt" : ""}">${label(n)}</span>`).join("");

  const planCards = plans
    .map(
      (p, i) => `
    <div class="plan">
      <div class="band" style="--a:${ANGLES[i % ANGLES.length]}deg"><b>PLAN ${i + 1}</b>${p.badge.trim() ? `<span>${esc(p.badge)}</span>` : ""}</div>
      <div class="body">
        <h3>${i + 1}안 · ${esc(p.name)}</h3>
        ${p.groups.trim() ? `<p class="sub">${esc(p.groups)}</p>` : ""}
        <dl>
          ${p.days.trim() ? `<dt>진행일</dt><dd>${esc(p.days)}</dd>` : ""}
          ${p.perPerson.trim() ? `<dt>1인당</dt><dd>${esc(p.perPerson)}</dd>` : ""}
        </dl>
        <ul class="pc">${lines(p.good).map((g) => `<li class="g">${esc(g)}</li>`).join("")}${lines(p.watch).map((w) => `<li class="w">${esc(w)}</li>`).join("")}</ul>
      </div>
    </div>`
    )
    .join("");

  const schedule = !hasSchedule
    ? ""
    : `
  <div class="page-break"></div>
  ${d.scheduleKicker.trim() ? `<p class="kicker">${esc(d.scheduleKicker)}</p>` : ""}
  <h2 class="sec">${esc(d.scheduleTitle || "일정")}</h2>
  <div class="two"${available.length && tables.length ? "" : ' style="grid-template-columns:1fr"'}>
    ${available.length ? `<div class="card">
      <p class="mini-h">${year}년 ${month}월 · 멘토 가능일</p>
      ${calendar(year, month, available)}
      <div class="legend"><span class="ok">멘토 가능일${d.timeLabel.trim() ? ` (${esc(d.timeLabel)})` : ""}</span><span>조율 필요</span></div>
      <div class="dates">${available.map((n) => `<b>${label(n)}</b>`).join("")}</div>
    </div>` : ""}
    ${tables.length ? `<div class="card">
      <p class="mini-h">하루 시간표${d.timeLabel.trim() ? ` · ${esc(d.timeLabel)}` : ""}</p>
      ${tables.map((t, i) => `${i ? '<div style="height:3mm"></div>' : ""}<table class="t"><tr><th colspan="3">${esc(t.title)}</th></tr>${t.rows.map((r) => `<tr><td class="tm">${esc(r.time)}</td><td>${esc(r.what)}</td><td class="ln">${esc(r.len)}</td></tr>`).join("")}</table>`).join("")}
      ${d.tableNote.trim() ? `<p class="note">${br(d.tableNote)}</p>` : ""}
    </div>` : ""}
  </div>
  ${placed.length ? `<div class="card" style="margin-top:4mm;break-inside:avoid">
    <p class="mini-h">안별 추천 일정 배치 (예시 · 조율 후 확정)</p>
    <table class="t">
      <tr><th style="width:24mm">안</th><th style="width:38mm">구성</th><th>추천 날짜</th><th style="width:34mm">예비일</th></tr>
      ${placed
        .map(
          (p) => `
      <tr class="plan-row">
        <td><span class="tag">${plans.indexOf(p) + 1}안</span></td>
        <td><b>${esc(p.name)}</b>${p.groups.trim() ? `<br /><span style="color:var(--mute)">${esc(p.groups)}</span>` : ""}</td>
        <td>${[p.setA, p.setB].map((s, k) => (s.trim() ? `<div><span class="mono" style="font-size:6.4pt;color:var(--mute);margin-right:1.4mm">${"AB"[k]}</span>${days(s, k === 1)}</div>` : "")).join("")}</td>
        <td>${[p.reserveA, p.reserveB].map((s) => (s.trim() ? `<div>${days(s, true)}</div>` : "")).join("")}</td>
      </tr>`
        )
        .join("")}
    </table>
    ${d.planNote.trim() ? `<p class="note">${br(d.planNote)}</p>` : ""}
  </div>` : ""}`;

  return `
<section class="sheet proposal" data-tab="offer" data-footer="${esc(d.titleLine || d.docTag)} 제안">
  <div class="top">${logo}<p class="doc-tag mono">${esc(d.docTag)}<br />PROPOSAL · ${year}</p></div>
  <div class="holo"><b>${esc(d.bandWord || "PROPOSAL")}</b></div>
  <div class="hero">
    <div>
      ${d.kicker.trim() ? `<p class="kicker">${esc(d.kicker)}</p>` : ""}
      <h1>${esc(d.titleLine)}${d.titleLine && (d.titleEm || d.titleTail) ? "<br />" : ""}${d.titleEm ? `<em>${esc(d.titleEm)}</em>` : ""}${esc(d.titleTail)}</h1>
      ${d.lead.trim() ? `<p class="lead">${br(d.lead)}</p>` : ""}
    </div>
    <dl class="info">${info.map((r) => `<dt>${esc(r.label)}</dt><dd>${esc(r.value)}</dd>`).join("")}</dl>
  </div>
  ${facts.length ? `<div class="facts" style="${cols(facts.length)}">${facts.map((f) => `<div class="fact"><b>${esc(f.num)}${f.unit ? `<small>${esc(f.unit)}</small>` : ""}</b><span>${esc(f.label)}</span></div>`).join("")}</div>` : '<div style="height:5mm"></div>'}
  ${deck.length ? `<p class="kicker">${esc(d.deckTitle)}</p><div class="deck" style="${cols(deck.length)}">${deck.map((s, i) => `<div class="slide"><div class="n">${String(i + 1).padStart(2, "0")}</div><h4>${esc(s.t)}</h4><p>${esc(s.d)}</p></div>`).join("")}</div>` : ""}
  ${plans.length ? `<p class="kicker">${esc(d.plansTitle)}</p><div class="plans" style="${cols(plans.length)}">${planCards}</div>` : ""}
  ${schedule}
  <div class="reply">
    <h3>회신 요청</h3>
    ${d.reply.trim() ? `<p>${br(d.reply)}</p>` : ""}
    ${plans.length || available.length ? `<div class="reply-grid"${plans.length && available.length ? "" : ' style="grid-template-columns:1fr"'}>
      ${plans.length ? `<div><p class="mini-h">진행 방식</p><div class="boxes">${plans.map((p, i) => `<label>${i + 1}안 ${esc(p.name)}</label>`).join("")}</div></div>` : ""}
      ${available.length ? `<div><p class="mini-h">가능한 날짜 (복수 선택)</p><div class="boxes">${available.map((n) => `<label>${label(n)}</label>`).join("")}</div></div>` : ""}
    </div>` : ""}
    <div class="contact">
      <span><b>${esc(mentor.name)}</b> · ${esc(mentor.title.split("·")[0].trim())}</span>
      ${mentor.phone ? `<span class="mono">${esc(mentor.phone)}</span>` : ""}
      <span class="mono">${esc(mentor.email)}</span>
    </div>
  </div>
</section>`;
}

const dateKey = (d: string) => {
  const m = String(d).match(/(\d{4})(?:\.(\d{2}))?/);
  return m ? Number(m[1]) * 100 + Number(m[2] ?? 0) : -1;
};
function recordGroups(records: InstitutionRecord[]) {
  const map = new Map<string, InstitutionRecord[]>();
  for (const r of records) {
    const key = r.year === null ? "온라인" : String(r.year);
    map.set(key, [...(map.get(key) ?? []), r]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a === "온라인" ? 1 : b === "온라인" ? -1 : Number(b) - Number(a)))
    .map(([year, rs]) => [year, [...rs].sort((a, b) => dateKey(b.date) - dateKey(a.date))] as const);
}
const recordList = (kind: "mentoring" | "lecture", title: string, records: InstitutionRecord[]) =>
  records.length
    ? `<section class="rec-block">
    <h3 class="rec-title"><span class="dot ${kind}"></span>${title}<span class="rec-count">${records.length}건</span></h3>
    ${recordGroups(records)
      .map(
        ([year, rs]) => `<div class="rec-year"><p class="rec-y${year === "온라인" ? " word" : ""}">${year}</p><ul>${rs
          .map((r) => `<li><span class="rec-d">${esc(r.date)}</span><span class="rec-b"><b>${esc(r.org)}</b> · ${esc(r.program)}<em class="${kind}">${esc(r.role)}</em></span></li>`)
          .join("")}</ul></div>`
      )
      .join("")}
  </section>`
    : "";

/** 멘토 프로필 한 장 (사이트 프로필 그대로: 생년월일·주소·서명 없음) */
export function profileSheet(m: Mentor, year: number) {
  const p = m.profile;
  const info = p?.info ?? [
    { label: "전화", value: m.phone ?? "" },
    { label: "이메일", value: m.email },
  ];
  const company = info.find((r) => r.label.includes("회사"));
  const startups = p?.startups ?? [];
  const videos = p?.videos ?? [];
  const records = p?.records;
  const fields = p?.specialties
    ? `<p class="kicker" style="margin-top:5mm">전문 분야</p><div class="fields">${specialties
        .map(
          (s, i) => `<div class="field"><div class="band" style="--a:${ANGLES[i % ANGLES.length]}deg"><b>0${i + 1}</b></div><div class="body"><h4 class="grad">${esc(s.title)}</h4><p>${esc(s.outcome)}</p><ul>${s.features.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div></div>`
        )
        .join("")}</div>`
    : `<p class="kicker" style="margin-top:5mm">전문 분야</p><div class="dates" style="margin:0 0 3mm">${m.tags.map((t) => `<b>${esc(t)}</b>`).join("")}</div>`;
  const left = [
    startups.length
      ? `<div class="card"><p class="mini-h">창업 이력</p><div class="startups">${startups
          .map((s, i) => `<div class="su${i === 0 ? " main" : ""}"><div class="p">${esc(s.period)} · ${esc(s.field)}</div><div class="o">${i === 0 ? `<span class="grad" style="margin:0;font-size:inherit;font-weight:900">${esc(s.org)}</span>` : esc(s.org)}<span>${esc(s.role)}</span></div></div>`)
          .join("")}</div></div>`
      : "",
    p?.education.length ? `<div class="card"><p class="mini-h">학력 · 자격</p><table class="pt">${p.education.map((e) => `<tr><td class="p">${esc(e.period)}</td><td class="o"><b>${esc(e.name)}</b></td><td class="r">${esc(e.note)}</td></tr>`).join("")}</table></div>` : "",
  ].join("");
  const right = [
    p?.career.length ? `<div class="card"><p class="mini-h">주요 경력</p><table class="pt">${p.career.map((c) => `<tr><td class="p">${esc(c.period.replace(/ · /g, "\n"))}</td><td class="o"><b>${esc(c.org)}</b> <span>· ${esc(c.duty)}</span></td><td class="r">${esc(c.pos)}</td></tr>`).join("")}</table></div>` : "",
    p?.pools.length ? `<div class="card"><p class="mini-h">스타트업 멘토 풀 등록</p><table class="pt">${p.pools.map((x) => `<tr><td class="p">${esc(x.period)}</td><td class="o"><b>${esc(x.org)}</b> <span>· ${esc(x.role)}</span></td></tr>`).join("")}</table></div>` : "",
  ].join("");
  const second =
    videos.length || records
      ? `<div class="page-break"></div>
  ${videos.length ? `<section class="videos-sec"><p class="kicker">창업 교육 영상</p><h2 class="sec">사업계획서 강의, 영상으로 공개되어 있습니다</h2><div class="videos">${videos
    .map(
      (v) => `<a class="video" href="${esc(v.url)}" target="_blank" rel="noopener"><div class="thumb"><img src="${esc(videoImage(v))}" alt="${esc(v.channel)} 강의 화면" /><span class="play" aria-hidden="true"></span><span class="ch">${esc(v.channel)}</span></div><div class="vbody"><p class="vnote mono">${esc(v.note)}</p><h4>${esc(v.topic)}</h4><p class="vlink mono">${esc(v.url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 48))}</p></div></a>`
    )
    .join("")}</div></section>` : ""}
  ${records ? `<p class="kicker" style="margin-top:7mm">기관 활동</p><h2 class="sec">기관 멘토링 · 강의 이력</h2><div class="records">${recordList("mentoring", "멘토링", records.mentoring)}${recordList("lecture", "강의", records.lecture)}</div>` : ""}`
      : "";

  return `
<section class="sheet profile" data-tab="profile-${esc(m.slug)}" data-footer="${esc(m.name)} 멘토 프로필" hidden>
  <div class="top">${logo}<p class="doc-tag mono">MENTOR PROFILE<br />${year} · ONAIR PLANET</p></div>
  <div class="holo" style="--a:32deg"><b>PROFILE</b></div>
  <div class="who">
    <div class="photo"><img src="${esc(m.photo)}" alt="${esc(m.name)} 멘토 사진" /></div>
    <div>
      <p class="kicker">멘토 소개</p>
      <h1 class="name">${esc(m.name)}${m.hanja || m.en ? `<small>${esc([m.hanja, m.en].filter(Boolean).join(" · "))}</small>` : ""}</h1>
      <p class="role">${esc(m.title)}</p>
      <p class="intro">${esc(m.summary)}</p>
    </div>
    <dl class="info">${(company ? info : [{ label: "소속", value: m.title }, ...info]).filter((r) => r.value).map((r) => `<dt>${esc(r.label)}</dt><dd>${esc(r.value)}</dd>`).join("")}</dl>
  </div>
  ${fields}
  ${left || right ? `<div class="ptwo"><div>${left}</div><div>${right}</div></div>` : ""}
  ${second}
</section>`;
}

/** 문서 전체: 탭 + 장들. 'PDF로 저장'은 지금 보이는 탭만 인쇄한다 */
export function offerDocument(offer: Offer, owner: Mentor, profiles: Mentor[]) {
  const d = offer.data;
  const tabs = [{ id: "offer", label: "제안 내용" }, ...profiles.map((m) => ({ id: `profile-${m.slug}`, label: `멘토 프로필 · ${m.name}` }))];
  const title = `${offer.title || d.titleLine || "제안서"} · 온에어플래닛`;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>${esc(title)}</title>
<link rel="icon" href="/brand/symbol.svg" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.min.css" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link href="https://fonts.googleapis.com/css2?family=Anton&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet" />
<style>${CSS}</style>
<style id="footer">@page { @bottom-left { content: "ONAIR PLANET"; font: 500 7.5pt "IBM Plex Mono", monospace; color: #8a93a8; } }</style>
</head>
<body>
<nav class="tabs" role="tablist" aria-label="제안서 문서">
  <span class="brand">ONAIR PLANET</span>
  ${tabs.map((t, i) => `<button type="button" role="tab" data-go="${esc(t.id)}" aria-selected="${i === 0}">${esc(t.label)}</button>`).join("")}
  <button type="button" class="print" onclick="window.print()">PDF로 저장 · 인쇄</button>
</nav>
${proposalSheet(d, owner).replace("data-tab=\"offer\"", 'data-tab="offer" role="tabpanel"')}
${profiles.map((m) => profileSheet(m, d.year)).join("")}
<script>
(function () {
  var buttons = document.querySelectorAll("[data-go]");
  var sheets = document.querySelectorAll(".sheet");
  var footer = document.getElementById("footer");
  function show(id) {
    var found = false;
    sheets.forEach(function (s) { var on = s.getAttribute("data-tab") === id; s.hidden = !on; if (on) { found = true; footer.textContent = '@page { @bottom-left { content: "ONAIR PLANET · ' + (s.getAttribute("data-footer") || "").replace(/["\\\\]/g, "") + '"; font: 500 7.5pt "IBM Plex Mono", monospace; color: #8a93a8; } }'; } });
    if (!found) return show("offer");
    buttons.forEach(function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-go") === id)); });
    document.title = (id === "offer" ? "" : "멘토 프로필 · ") + ${JSON.stringify(title).replace(/</g, "\\u003c")};
  }
  buttons.forEach(function (b) { b.addEventListener("click", function () { var id = b.getAttribute("data-go"); try { history.replaceState(null, "", "#" + id); } catch (e) {} show(id); window.scrollTo(0, 0); }); });
  show(location.hash.slice(1) || "offer");
})();
</script>
</body>
</html>`;
}
