/** 커뮤니티: 글, 답, 붙인 사진 · 영상 · 링크의 모양과 확인. 화면과 서버가 함께 쓴다 */

export const BOARD = ["고민", "경험담", "지원사업", "자유", "만든 것"];
export const MAX = { title: 80, body: 5000, reply: 1000, name: 12, media: 10, videos: 2, links: 5 } as const;
export const IMAGE_BYTES = 8 * 1024 * 1024, VIDEO_BYTES = 50 * 1024 * 1024;
export const MIMES = ["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/quicktime", "video/webm"] as const;
export type Mime = (typeof MIMES)[number];

export type Media = { id: string; kind: "image" | "video"; w: number; h: number; /** 영상의 첫 장면 */ poster?: string };
export type Link = { url: string; /** 유튜브 영상 번호 */ yt?: string; title?: string };
export type Role = "mentor" | "admin";
export type Status = "public" | "hidden";

/** 화면으로 나가는 글. 누가 썼는지(계정)는 넣지 않는다 */
export type PublicPost = {
  id: string; board: number; at: number; edited?: boolean; by: string; role?: Role; title: string; body: string;
  media: Media[]; links: Link[]; same: number; count: number; me?: boolean; liked?: boolean; answered?: boolean; hidden?: boolean;
};
export type PublicReply = { id: string; to?: string; at: number; by: string; role?: Role; op?: boolean; me?: boolean; text: string; /** 지운 답: 아래에 답글이 있어 자리만 남긴다 */ gone?: boolean };

export const fileHref = (id: string) => "/mentoring/me/talk/files/" + id;
export const idOk = (id: unknown): id is string => typeof id === "string" && /^[A-Za-z0-9_-]{8,40}$/.test(id);

/** 유튜브 주소에서 영상 번호를 꺼낸다 (보기 · 짧은 주소 · 쇼츠 · 라이브 · 퍼가기) */
export function youtubeId(url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  const id = host === "youtu.be" ? u.pathname.split("/")[1]
    : host === "youtube.com" || host === "youtube-nocookie.com"
      ? u.pathname === "/watch" ? u.searchParams.get("v") : /^\/(shorts|live|embed)\/([^/]+)/.exec(u.pathname)?.[2]
      : null;
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/** 적은 주소를 웹 주소로. http와 https만 받고, 앞을 빼고 적어도 된다 */
export function webUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!text || text.length > 1000 || /\s/.test(text)) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/]+:\d/.test(text) ? text : "https://" + text);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (u.username || u.password || !/\.[^.\d][^.]*$/.test(u.hostname)) return null;
    return u.href;
  } catch { return null; }
}
export const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

/** 본문을 글과 주소로 나눈다. 주소 끝의 마침표와 닫는 괄호는 글로 본다 */
export function split(text: string): { text: string; url?: string }[] {
  const out: { text: string; url?: string }[] = [];
  let at = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<>"']+/g)) {
    const shown = m[0].replace(/[.,!?:;)\]}”’」』]+$/, ""), url = webUrl(shown);
    if (!url) continue;
    if (m.index > at) out.push({ text: text.slice(at, m.index) });
    out.push({ text: shown, url });
    at = m.index + shown.length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

const line = (v: unknown, max: number) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
const long = (v: unknown, max: number) => typeof v === "string"
  ? v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\n{4,}/g, "\n\n\n").trim().slice(0, max) : "";
const size = (v: unknown) => typeof v === "number" && v > 0 && v < 20_000 ? Math.round(v) : 0;

/** 운영자나 멘토로 보이는 별명은 그 사람만 쓴다 */
export const nameTaken = (name: string) => /멘토|운영|관리자|온에어|admin|onair/i.test(name.replace(/[\s._-]/g, ""));
export const readName = (v: unknown) => line(v, MAX.name);
export const readReply = (v: unknown) => long(v, MAX.reply);

export type PostInput = { board: number; title: string; body: string; media: Media[]; links: Link[] };
export function readPost(raw: unknown): PostInput | null {
  const b = (raw ?? {}) as Record<string, unknown>;
  const board = Number.isInteger(b.board) && BOARD[b.board as number] ? b.board as number : -1;
  const title = line(b.title, MAX.title), body = long(b.body, MAX.body);
  if (board < 0 || !title) return null;
  const media: Media[] = [];
  for (const m of Array.isArray(b.media) ? b.media.slice(0, MAX.media) : []) {
    if (!idOk(m?.id) || (m.kind !== "image" && m.kind !== "video") || media.some(x => x.id === m.id)) return null;
    media.push({ id: m.id, kind: m.kind, w: size(m.w), h: size(m.h), ...(m.kind === "video" && idOk(m.poster) ? { poster: m.poster } : {}) });
  }
  if (media.filter(m => m.kind === "video").length > MAX.videos) return null;
  // 따로 붙인 주소와, 본문에 적은 유튜브 주소
  const urls = [...(Array.isArray(b.links) ? b.links.slice(0, MAX.links).map(l => webUrl(l?.url)) : []), ...split(body).filter(p => p.url && youtubeId(p.url)).map(p => p.url!)];
  const links: Link[] = [];
  for (const url of urls) {
    if (!url) continue;
    const yt = youtubeId(url);
    if (links.length < MAX.links && !links.some(l => yt ? l.yt === yt : l.url === url)) links.push(yt ? { url, yt } : { url });
  }
  if (!body && !media.length && !links.length) return null;
  return { board, title, body, media, links };
}

/** 파일 머리로 형식을 알아낸다. 이름이나 브라우저가 적어 준 형식은 믿지 않는다 */
export function sniff(head: Uint8Array): Mime | null {
  const hex = [...head.subarray(0, 12)].map(n => n.toString(16).padStart(2, "0")).join("");
  const ascii = (a: number, b: number) => String.fromCharCode(...head.subarray(a, b));
  if (hex.startsWith("ffd8ff")) return "image/jpeg";
  if (hex.startsWith("89504e470d0a1a0a")) return "image/png";
  if (/^GIF8[79]a/.test(ascii(0, 6))) return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (hex.startsWith("1a45dfa3")) return "video/webm";
  if (ascii(4, 8) === "ftyp") return ascii(8, 12) === "qt  " ? "video/quicktime" : /^(isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|dash|3gp)/.test(ascii(8, 12)) ? "video/mp4" : null;
  return null;
}
