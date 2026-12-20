/**
 * 연결 기록: 사이트에 쌓인 기록(행사 멘토링 신청 · 1:1 멘토링 · 멘토링 · 고객관리 · PMF 인터뷰 · 직접 적은 소개)을
 * 이메일 기준으로 한 사람에게 묶어, 누가 어떤 프로그램에 참여했고 어느 멘토와 만났고 누구를 통해 연결됐는지 보여 준다.
 *
 * 노드(key): 사람 = 소문자 이메일, 멘토 = "mentor:<slug>", 프로그램 = "event:<slug>" · "project:<id>"
 * 이 파일은 계산만 한다 (저장소 · 화면 없이). 누가 무엇을 보는지는 아래 보기 함수에서 거른다.
 */

export type NodeKind = "person" | "mentor" | "program";
export type TieKind = "request" | "mentoring" | "group" | "contact" | "pmf" | "intro" | "role";

export const TIE_LABEL: Record<TieKind, string> = {
  request: "멘토링 신청",
  mentoring: "1:1 멘토링",
  group: "멘토링 참여",
  contact: "멘토 고객관리",
  pmf: "PMF 인터뷰",
  intro: "소개",
  role: "멘토로 참여",
};

/** 두 노드 사이의 한 번의 만남 */
export type Tie = {
  id: string;
  kind: TieKind;
  a: string;
  b: string;
  /** YYYY-MM-DD */
  at: string;
  /** 어떤 프로그램에서 (program key) */
  program?: string;
  /** 소개한 사람 (노드 key 또는 이름) */
  via?: string;
  /** 짧은 설명 (예: 고객관리의 '어디서 만났는지', 소개 메모) */
  note?: string;
};

export type NetNode = { key: string; kind: NodeKind; name: string; sub: string };

export type Network = { nodes: Map<string, NetNode>; ties: Tie[]; byNode: Map<string, Tie[]> };

/** 직접 적은 소개 기록 (운영자 · 멘토가 남긴다) */
export type NetworkLink = { id: string; a: string; b: string; via: string; note: string; by: string; created_at: string };

type Named = { email: string; name?: string; org?: string; at: string };

export type NetworkSources = {
  mentors: { slug: string; name: string; title?: string; emails?: string[] }[];
  events: { slug: string; name: string; date: string; mentors: string[]; speakers: string[] }[];
  projects: { id: string; mentor: string; name: string; created_at: string }[];
  inquiries: { id: string; mentor: string; name: string; organization: string; email: string; created_at: string; details?: { event?: string; eventName?: string; cancelled?: unknown; released?: unknown } | null }[];
  bookings: { id: string; mentor: string; name: string; org: string; email: string; date: string; status: string; project?: string | null }[];
  groupSignups: { id: string; mentor: string; project: string; name: string; email: string; company: string; status: string; created_at: string }[];
  contacts: { id: string; mentor: string; email: string; person: string; org: string; met: string; created_at: string }[];
  pmfMembers: { email: string; name: string; company: string; title: string }[];
  pmfRequests: { id: string; from_email: string; to_email: string; status: string; created_at: string; decided_at: string | null }[];
  links: NetworkLink[];
};

export const mentorKey = (slug: string) => `mentor:${slug}`;
export const eventKey = (slug: string) => `event:${slug}`;
export const projectKey = (id: string) => `project:${id}`;
export const isPersonKey = (key: string) => key.includes("@") && !key.includes(":");
export const kindOfNode = (key: string): NodeKind => (key.startsWith("mentor:") ? "mentor" : key.startsWith("event:") || key.startsWith("project:") ? "program" : "person");

const day = (iso: string | null | undefined) => (iso ?? "").slice(0, 10);
const clean = (email: string | null | undefined) => (email ?? "").trim().toLowerCase();
const okEmail = (email: string) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email);

export function buildNetwork(src: NetworkSources): Network {
  const nodes = new Map<string, NetNode>();
  const ties: Tie[] = [];
  // 멘토가 쓰는 이메일은 사람이 아니라 그 멘토 노드로 본다
  const mentorByEmail = new Map<string, string>();
  for (const m of src.mentors) {
    nodes.set(mentorKey(m.slug), { key: mentorKey(m.slug), kind: "mentor", name: m.name, sub: m.title ? `멘토 · ${m.title}` : "멘토" });
    for (const e of m.emails ?? []) if (clean(e)) mentorByEmail.set(clean(e), mentorKey(m.slug));
  }
  const program = (key: string, name: string, sub: string) => {
    if (!nodes.has(key)) nodes.set(key, { key, kind: "program", name, sub });
    return key;
  };
  for (const e of src.events) program(eventKey(e.slug), e.name, `행사 · ${e.date}`);
  for (const p of src.projects) program(projectKey(p.id), p.name, `멘토링 · ${nodes.get(mentorKey(p.mentor))?.name ?? ""} 멘토`.trim());

  // 사람: 가장 최근 기록의 이름 · 소속을 쓴다
  const seen = new Map<string, Named>();
  const person = (raw: string, name: string | undefined, org: string | undefined, at: string): string | null => {
    const email = clean(raw);
    if (!email || !okEmail(email)) return null;
    const asMentor = mentorByEmail.get(email);
    if (asMentor) return asMentor;
    const before = seen.get(email);
    if (!before || at >= before.at) seen.set(email, { email, name: name?.trim() || before?.name, org: org?.trim() || before?.org, at });
    return email;
  };
  const mentorNode = (slug: string) => (nodes.has(mentorKey(slug)) ? mentorKey(slug) : null);
  const add = (t: Omit<Tie, "a" | "b"> & { a: string | null; b: string | null }) => {
    if (!t.a || !t.b || t.a === t.b) return;
    ties.push({ ...t, a: t.a, b: t.b });
  };

  // 행사에 멘토 · 연사로 참여
  for (const e of src.events) {
    for (const slug of new Set([...e.mentors, ...e.speakers])) {
      add({ id: `role:${e.slug}:${slug}`, kind: "role", a: mentorNode(slug), b: eventKey(e.slug), at: e.date, program: eventKey(e.slug) });
    }
  }
  // 멘토링을 연 멘토
  for (const p of src.projects) add({ id: `role:${p.id}`, kind: "role", a: mentorNode(p.mentor), b: projectKey(p.id), at: day(p.created_at), program: projectKey(p.id) });

  for (const q of src.inquiries) {
    const at = day(q.created_at);
    // 운영자가 취소한 행사 요청은 관계로 세지 않는다
    if (q.details?.cancelled || q.details?.released) continue;
    const ev = q.details?.event;
    const prog = ev ? program(eventKey(ev), q.details?.eventName || ev, "행사") : undefined;
    add({ id: `inq:${q.id}`, kind: "request", a: person(q.email, q.name, q.organization, at), b: mentorNode(q.mentor), at, program: prog });
  }
  for (const b of src.bookings) {
    if (b.status !== "confirmed") continue;
    const prog = b.project && nodes.has(projectKey(b.project)) ? projectKey(b.project) : undefined;
    add({ id: `bk:${b.id}`, kind: "mentoring", a: person(b.email, b.name, b.org, b.date), b: mentorNode(b.mentor), at: b.date, program: prog });
  }
  for (const g of src.groupSignups) {
    if (g.status !== "confirmed") continue;
    const at = day(g.created_at);
    const prog = nodes.has(projectKey(g.project)) ? projectKey(g.project) : undefined;
    add({ id: `grp:${g.id}`, kind: "group", a: person(g.email, g.name, g.company, at), b: mentorNode(g.mentor), at, program: prog });
  }
  for (const c of src.contacts) {
    const at = day(c.created_at);
    add({ id: `ct:${c.id}`, kind: "contact", a: person(c.email, c.person, c.org, at), b: mentorNode(c.mentor), at, note: c.met?.trim() || undefined });
  }
  const member = new Map(src.pmfMembers.map((m) => [clean(m.email), m]));
  for (const r of src.pmfRequests) {
    if (r.status !== "accepted") continue;
    const at = day(r.decided_at || r.created_at);
    const f = member.get(clean(r.from_email));
    const t = member.get(clean(r.to_email));
    add({ id: `pmf:${r.id}`, kind: "pmf", a: person(r.from_email, f?.name, f?.company, at), b: person(r.to_email, t?.name, t?.company, at), at });
  }
  for (const l of src.links) {
    const at = day(l.created_at);
    const node = (k: string) => (isPersonKey(clean(k)) ? person(k, undefined, undefined, "") : nodes.has(k) ? k : null);
    const via = l.via.trim();
    add({ id: `link:${l.id}`, kind: "intro", a: node(l.a), b: node(l.b), at, via: via ? (isPersonKey(clean(via)) ? (mentorByEmail.get(clean(via)) ?? clean(via)) : via) : undefined, note: l.note.trim() || undefined });
  }
  // PMF 회원 정보로 이름 · 소속을 채운다 (기록에 이름이 없을 때)
  for (const [email, m] of member) {
    const s = seen.get(email);
    if (s) seen.set(email, { ...s, name: s.name || m.name, org: s.org || [m.company, m.title].filter(Boolean).join(" · ") });
  }
  for (const [email, s] of seen) nodes.set(email, { key: email, kind: "person", name: s.name || email.split("@")[0], sub: s.org || "" });

  ties.sort((x, y) => y.at.localeCompare(x.at) || x.id.localeCompare(y.id));
  const byNode = new Map<string, Tie[]>();
  for (const t of ties) {
    for (const k of [t.a, t.b]) {
      const list = byNode.get(k);
      if (list) list.push(t);
      else byNode.set(k, [t]);
    }
  }
  return { nodes, ties, byNode };
}

/** 한 사람(또는 멘토)의 히스토리 */
export type History = {
  node: NetNode;
  /** 참여한 프로그램 */
  programs: { key: string; name: string; sub: string; at: string; how: string[] }[];
  /** 만난 멘토 (어떻게 만났는지) */
  mentors: { key: string; name: string; at: string; how: string[] }[];
  /** 직접 연결된 사람 (PMF 인터뷰 · 소개) */
  people: { key: string; name: string; sub: string; at: string; how: string[]; via?: string }[];
  /** 이 사람을 소개한 사람 · 이 사람이 소개한 연결 */
  intros: { at: string; text: string; note?: string; linkId?: string }[];
  /** 시간순 기록 */
  timeline: { at: string; text: string }[];
};

const other = (t: Tie, key: string) => (t.a === key ? t.b : t.a);
/** 받침이 있으면 "과", 없으면 "와" (한글이 아니면 "와(과)") */
const wa = (word: string) => {
  const c = word.trim().slice(-1).charCodeAt(0);
  if (!(c >= 0xac00 && c <= 0xd7a3)) return `${word}와(과)`;
  return `${word}${(c - 0xac00) % 28 ? "과" : "와"}`;
};
const push = (list: string[], v: string) => (list.includes(v) ? list : list.push(v));

/**
 * 히스토리. canSee는 보는 사람이 볼 수 있는 노드인지 (운영자는 모두).
 * 볼 수 없는 사람이 얽힌 기록은 통째로 빠진다 (멘토 · 프로그램은 누구나 보이는 정보라 남긴다)
 */
export function historyOf(net: Network, key: string, canSee: (key: string) => boolean = () => true, showNote: (t: Tie) => boolean = () => true): History | null {
  const node = net.nodes.get(key);
  if (!node) return null;
  const name = (k: string) => net.nodes.get(k)?.name ?? (k.includes("@") || k.includes(":") ? "알 수 없음" : k);
  const visible = (k: string) => kindOfNode(k) !== "person" || k === key || canSee(k);
  const programs = new Map<string, History["programs"][number]>();
  const mentors = new Map<string, History["mentors"][number]>();
  const people = new Map<string, History["people"][number]>();
  const intros: History["intros"] = [];
  const timeline: History["timeline"] = [];
  for (const t of net.byNode.get(key) ?? []) {
    const o = other(t, key);
    if (!visible(o) || (t.via && kindOfNode(t.via) === "person" && t.via.includes("@") && !visible(t.via))) continue;
    const label = TIE_LABEL[t.kind];
    // 메모(고객관리의 '만난 곳', 소개 메모)는 적은 쪽이 허락한 사람에게만
    const note = showNote(t) ? t.note : undefined;
    const prog = t.program ? net.nodes.get(t.program) : undefined;
    const progKey = kindOfNode(o) === "program" ? o : t.program;
    if (progKey && net.nodes.get(progKey)) {
      const p = net.nodes.get(progKey)!;
      const row = programs.get(progKey) ?? { key: progKey, name: p.name, sub: p.sub, at: t.at, how: [] };
      if (t.at < row.at) row.at = t.at;
      push(row.how, t.kind === "role" ? "멘토로 참여" : label);
      programs.set(progKey, row);
    }
    const ok = net.nodes.get(o);
    if (ok?.kind === "mentor") {
      const row = mentors.get(o) ?? { key: o, name: ok.name, at: t.at, how: [] };
      if (t.at < row.at) row.at = t.at;
      push(row.how, prog ? `${prog.name} · ${label}` : note ? `${label} · ${note}` : label);
      mentors.set(o, row);
    } else if (ok?.kind === "person") {
      const row = people.get(o) ?? { key: o, name: ok.name, sub: ok.sub, at: t.at, how: [], via: undefined as string | undefined };
      push(row.how, label);
      if (t.via) row.via = name(t.via);
      people.set(o, row);
    }
    if (t.kind === "intro") {
      intros.push({ at: t.at, text: t.via ? `${name(t.via)}의 소개로 ${wa(name(o))} 연결` : `${wa(name(o))} 연결`, note, linkId: t.id.startsWith("link:") ? t.id.slice(5) : undefined });
    }
    const where = prog ? ` (${prog.name})` : note && t.kind === "contact" ? ` (${note})` : "";
    timeline.push({ at: t.at, text: t.kind === "role" ? `${name(o)}에 멘토로 참여` : `${name(o)} · ${label}${where}${t.via ? ` · ${name(t.via)} 소개` : ""}` });
  }
  const byDate = <T extends { at: string }>(a: T, b: T) => b.at.localeCompare(a.at);
  return {
    node,
    programs: [...programs.values()].sort(byDate),
    mentors: [...mentors.values()].sort(byDate),
    people: [...people.values()].sort(byDate),
    intros,
    timeline,
  };
}

/** 목록에 보일 사람 한 줄 */
export type PersonRow = { key: string; name: string; sub: string; programs: number; mentors: number; people: number; last: string };

export function personRows(net: Network, keys?: Iterable<string>): PersonRow[] {
  const out: PersonRow[] = [];
  for (const key of keys ?? net.nodes.keys()) {
    const n = net.nodes.get(key);
    if (!n || n.kind !== "person") continue;
    const ties = net.byNode.get(key) ?? [];
    const programs = new Set<string>();
    const mentors = new Set<string>();
    const people = new Set<string>();
    for (const t of ties) {
      const o = other(t, key);
      if (t.program) programs.add(t.program);
      const k = kindOfNode(o);
      if (k === "mentor") mentors.add(o);
      else if (k === "person") people.add(o);
      else programs.add(o);
    }
    out.push({ key, name: n.name, sub: n.sub, programs: programs.size, mentors: mentors.size, people: people.size, last: ties[0]?.at ?? "" });
  }
  return out.sort((a, b) => b.last.localeCompare(a.last) || a.name.localeCompare(b.name, "ko"));
}

/** 멘토가 만난 사람 (그 멘토와 기록이 있는 사람) */
export function peopleOfMentor(net: Network, slug: string): Set<string> {
  const me = mentorKey(slug);
  const out = new Set<string>();
  for (const t of net.byNode.get(me) ?? []) {
    const o = other(t, me);
    if (kindOfNode(o) === "person") out.add(o);
  }
  return out;
}

/** 이 사람을 아는 멘토 (그 사람을 몰라도 누구를 통해 닿을 수 있는지) */
export function mentorsWhoKnow(net: Network, key: string): string[] {
  return [...new Set((net.byNode.get(key) ?? []).map((t) => other(t, key)).filter((k) => kindOfNode(k) === "mentor"))].map((k) => net.nodes.get(k)?.name ?? k);
}
