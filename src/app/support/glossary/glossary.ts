/** 스타트업 용어사전 (public/support/glossary.json, 통합마스터 v3.2): 글 속 용어 찾기와 검색어 → 용어 */
export type Term = { term: string; en: string; cat: string; summary: string; desc: string; tip: string; rel: string[] };
export type Glossary = { meta: { built: string; note: string }; categories: { id: string; name: string }[]; terms: Term[] };

/** 한 용어를 글 속에서 부르는 이름들: "팁스(TIPS)" → 팁스 · TIPS, "TAM·SAM·SOM" → TAM · SAM · SOM */
export function namesOf(t: Term) {
  const names = new Set<string>();
  const add = (s: string) => { s = s.trim(); if (s.length >= 2) names.add(s); };
  const inner = t.term.match(/^(.+?)\s*\((.+)\)$/);
  const parts = inner ? [inner[1], inner[2]] : [t.term];
  for (const p of parts) for (const piece of p.split("·")) add(piece);
  return [...names];
}

const latin = /^[A-Za-z0-9&-]+$/;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export type Matcher = { pattern: RegExp; byName: Map<string, Term> };

/** 짧은 한글 이름은 다른 낱말 속에서 잡히지 않게 ("투자부담"의 자부담, "실사용"의 실사) */
function korean(n: string) {
  if (n.length > 3) return escape(n);
  const tail = n.length <= 2 ? "(?![가-힣])|(?=[은는이가을를의에와과도만로])" : "";
  return `(?<![가-힣])${escape(n)}${tail ? `(?:${tail})` : ""}`;
}

/** 긴 이름부터 찾아 "팁스 운영사"가 "운영사"보다 먼저 잡힌다. 영문 약어는 단어 경계에서만 (IP ≠ IPO) */
export function matcher(terms: Term[]): Matcher {
  const byName = new Map<string, Term>();
  for (const t of terms) for (const n of namesOf(t)) if (!byName.has(n.toLowerCase())) byName.set(n.toLowerCase(), t);
  const names = [...byName.keys()].sort((a, b) => b.length - a.length);
  const source = names.map(n => latin.test(n) ? `(?<![A-Za-z0-9])${escape(n)}(?![A-Za-z0-9])`
    : /^[가-힣]+$/.test(n) ? korean(n) : escape(n)).join("|");
  return { pattern: new RegExp(source, "gi"), byName };
}

export type Piece = string | { text: string; term: Term };

/** 글을 조각으로 나눈다. 같은 용어는 처음 한 번만, 한 글에 최대 `limit`개까지 표시해 밑줄이 어지럽지 않게 */
export function pieces(text: string, m: Matcher, limit = 6): Piece[] {
  const out: Piece[] = [];
  const seen = new Set<Term>();
  let last = 0;
  for (const hit of text.matchAll(m.pattern)) {
    const term = m.byName.get(hit[0].toLowerCase());
    if (!term || seen.has(term) || seen.size >= limit) continue;
    seen.add(term);
    if (hit.index > last) out.push(text.slice(last, hit.index));
    out.push({ text: hit[0], term });
    last = hit.index + hit[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** "SAFE가 뭐야", "자부담 뜻", "런웨이란?" 처럼 용어를 묻는 검색이면 그 용어 */
export function askedTerm(query: string, m: Matcher): Term | undefined {
  const q = query.trim().replace(/\s*\?$/, "").toLowerCase();
  if (q.length < 2 || q.length > 30) return undefined;
  // 묻는 말을 떼어 본 후보들 중 사전에 있는 이름 ("런웨이란" → 런웨이, "SAFE가 뭐야" → safe)
  const bare = q.replace(/\s*(뭐야|뭔가요|뭐예요|뭐에요|무엇인가요|무슨 뜻|뜻은|뜻|의미)$/, "").trim();
  const candidates = [q, bare, bare.replace(/(이|가)$/, ""), bare.replace(/란$/, ""), bare.replace(/이란$/, "")];
  for (const c of candidates) if (c.length >= 2 && m.byName.has(c)) return m.byName.get(c);
  return undefined;
}

let cache: Promise<Glossary | null> | undefined;
export function loadGlossary() {
  cache ??= fetch("/support/glossary.json").then(r => r.ok ? r.json() as Promise<Glossary> : null).catch(() => null);
  return cache;
}
