"use client";

import { useEffect, useRef, useState } from "react";
import { Orb } from "@/components/ui/Orb";
import { BOARD, hostOf, MAX, split, webUrl, youtubeId, type Link, type Media } from "@/lib/talk/talk";
import { attach, AttachError, coverOf, ytCover } from "./attach";
import { Icon } from "./Icon";
import type { Tale } from "./talk-examples";
import { failed, type Talk } from "./useTalk";
import s from "./plaza.module.css";
import t from "./talk.module.css";
import a from "./talk-media.module.css";

/** 올리는 중이거나 올린 파일 하나 */
type Piece = { key: number; kind: Media["kind"]; part: number; cover?: string; done?: Media };
let keys = 0;

/** 글쓰기와 고치기. 닫아도 쓰던 글은 남아 있고, 올리면 비운다 */
export function TalkWrite({ open, tale, board, talk, close, done }: {
  open: boolean; tale?: Tale; board: number; talk: Talk; close: () => void; done: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null), stops = useRef(new Map<number, AbortController>());
  const [picked, setPick] = useState<number>();
  const pick = picked ?? tale?.b ?? board;
  const [body, setBody] = useState(tale?.body ?? "");
  const [pieces, setPieces] = useState<Piece[]>(() => (tale?.media ?? []).map(m => ({ key: ++keys, kind: m.kind, part: 1, cover: coverOf(m), done: m })));
  const [links, setLinks] = useState<Link[]>(() => (tale?.links ?? []).filter(l => !split(tale?.body ?? "").some(p => p.url && youtubeId(p.url) === l.yt && l.yt)));
  const [asking, setAsking] = useState(false);
  const [warn, setWarn] = useState("");
  const [sending, setSending] = useState(false);
  const waiting = pieces.filter(p => !p.done);

  useEffect(() => {
    const el = dialog.current;
    if (open && !el?.open) el?.showModal(); else if (!open && el?.open) el.close();
  }, [open]);
  useEffect(() => { const all = stops.current; return () => all.forEach(c => c.abort()); }, []);

  const edit = (key: number, next: Partial<Piece>) => setPieces(all => all.map(p => p.key === key ? { ...p, ...next } : p));
  function drop(key: number) {
    stops.current.get(key)?.abort();
    setPieces(all => all.filter(p => p.key !== key));
  }
  function add(files: File[], kind: Media["kind"]) {
    setWarn("");
    const room = MAX.media - pieces.length, films = MAX.videos - pieces.filter(p => p.kind === "video").length;
    const take = files.slice(0, Math.max(0, kind === "video" ? Math.min(room, films) : room));
    if (take.length < files.length) setWarn(kind === "video" ? `영상은 ${MAX.videos}개까지 붙일 수 있습니다.` : `사진과 영상은 ${MAX.media}개까지 붙일 수 있습니다.`);
    const added = take.map(file => ({ file, piece: { key: ++keys, kind, part: 0 } as Piece }));
    setPieces(all => [...all, ...added.map(x => x.piece)]);
    // 사진 여러 장은 고른 차례대로 하나씩 올린다
    void added.reduce((before, { file, piece }) => before.then(async () => {
      const stop = new AbortController();
      stops.current.set(piece.key, stop);
      try {
        const media = await attach(file, kind, part => edit(piece.key, { part }), stop.signal);
        edit(piece.key, { done: media, part: 1, cover: coverOf(media) });
      } catch (e) {
        if (stop.signal.aborted) return;
        setPieces(all => all.filter(p => p.key !== piece.key));
        setWarn(e instanceof AttachError ? e.message : "올리지 못했습니다. 다시 해 주세요.");
      } finally { stops.current.delete(piece.key); }
    }), Promise.resolve());
  }
  function addLink(input: HTMLInputElement) {
    const url = webUrl(input.value);
    if (!url) return setWarn("웹 주소를 확인해 주세요.");
    if (links.length >= MAX.links) return setWarn(`링크는 ${MAX.links}개까지 붙일 수 있습니다.`);
    const yt = youtubeId(url) ?? undefined;
    if (!links.some(l => yt ? l.yt === yt : l.url === url)) setLinks([...links, yt ? { url, yt } : { url }]);
    setWarn(""); setAsking(false);
  }
  async function submit(form: HTMLFormElement) {
    const title = String(new FormData(form).get("title")).trim();
    if (pick < 0) return setWarn("게시판을 골라 주세요.");
    if (!title) return setWarn("제목을 적어 주세요.");
    const media = pieces.flatMap(p => p.done ?? []);
    if (!body.trim() && !media.length && !links.length) return setWarn("내용을 적거나 사진, 영상, 링크를 붙여 주세요.");
    setSending(true); setWarn("");
    const r = await talk.write({ board: pick, title, body, media, links }, tale?.id);
    setSending(false);
    if (failed(r)) return setWarn(r.error);
    done(r.post.id);
  }

  // 본문에 적은 유튜브 주소도 영상으로 붙는다
  const typed = split(body).flatMap(p => { const yt = p.url && youtubeId(p.url); return yt && !links.some(l => l.yt === yt) ? [yt] : []; });
  const percent = waiting.length ? Math.round(waiting.reduce((n, p) => n + p.part, 0) / waiting.length * 100) : 100;
  const name = tale ? "글 고치기" : "글쓰기";

  return <dialog ref={dialog} className={s.modal + " " + t.modal + " " + t.sheet} aria-label={name} onClose={close}>
    <div>
      <button type="button" className={s.close} aria-label="닫기" onClick={() => dialog.current?.close()}><Icon name="close"/></button>
      <h2>{name}</h2>
      <form className={t.form} onSubmit={e => { e.preventDefault(); if (!sending && !waiting.length) void submit(e.currentTarget); }}>
        <div role="group" aria-label="게시판 고르기" className={t.picks}>
          {BOARD.map((b, i) => <button type="button" key={b} aria-pressed={pick === i} onClick={() => { setPick(i); setWarn(""); }}>{b}</button>)}
        </div>
        <input name="title" aria-label="제목" placeholder="제목" maxLength={MAX.title} defaultValue={tale?.title}/>
        <textarea name="body" aria-label="내용" placeholder="내용" rows={7} maxLength={MAX.body} value={body} onChange={e => setBody(e.target.value)}
          onPaste={e => { const shots = [...e.clipboardData.files].filter(f => f.type.startsWith("image/")); if (shots.length) { e.preventDefault(); add(shots, "image"); } }}/>
        {(!!pieces.length || !!links.length || !!typed.length) && <ul className={a.pieces} aria-label="붙인 것">
          {pieces.map(p => <li key={p.key} aria-busy={!p.done} style={p.cover ? { backgroundImage: `url(${p.cover})` } : undefined}>
            {p.done ? p.kind === "video" && <i><Icon name="play" size={18} filled/></i> : <span>{Math.round(p.part * 100)}%</span>}
            <button type="button" aria-label={(p.kind === "video" ? "영상" : "사진") + " 빼기"} onClick={() => drop(p.key)}><Icon name="close" size={15}/></button>
          </li>)}
          {links.map(l => <li key={l.url} data-link={!l.yt || undefined} style={l.yt ? { backgroundImage: `url(${ytCover(l.yt)})` } : undefined}>
            {l.yt ? <i><Icon name="play" size={18} filled/></i> : <><Icon name="link" size={18}/><span>{hostOf(l.url)}</span></>}
            <button type="button" aria-label="링크 빼기" onClick={() => setLinks(links.filter(x => x !== l))}><Icon name="close" size={15}/></button>
          </li>)}
          {typed.map(yt => <li key={yt} style={{ backgroundImage: `url(${ytCover(yt)})` }}><i><Icon name="play" size={18} filled/></i></li>)}
        </ul>}
        {asking && <div className={a.ask}>
          <input type="url" inputMode="url" aria-label="유튜브나 웹 주소" placeholder="유튜브나 웹 주소" autoFocus
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addLink(e.currentTarget); } }}/>
          <button type="button" onClick={e => addLink(e.currentTarget.previousElementSibling as HTMLInputElement)}>붙이기</button>
        </div>}
        <div className={a.tools}>
          <label><Icon name="photo"/>사진<input type="file" accept="image/*" multiple onChange={e => { add([...e.target.files ?? []], "image"); e.target.value = ""; }}/></label>
          <label><Icon name="film"/>영상<input type="file" accept="video/mp4,video/quicktime,video/webm,.mov" onChange={e => { add([...e.target.files ?? []], "video"); e.target.value = ""; }}/></label>
          <button type="button" aria-expanded={asking} onClick={() => setAsking(!asking)}><Icon name="link"/>링크</button>
        </div>
        {warn && <p role="alert" className={t.warn}>{warn}</p>}
        <div className={a.end}>
          {tale ? <span/> : <NameInput talk={talk}/>}
          <button type="submit" className={s.cta} disabled={sending || !!waiting.length}>{waiting.length ? `올리는 중 ${percent}%` : tale ? "고치기" : "올리기"}<Orb/></button>
        </div>
      </form>
    </div>
  </dialog>;
}

export const NameInput = ({ talk }: { talk: Talk }) =>
  <input className={a.name} aria-label="별명" placeholder="별명 (비우면 익명)" maxLength={MAX.name} autoComplete="off" value={talk.name} onChange={e => talk.setName(e.target.value)}/>;
