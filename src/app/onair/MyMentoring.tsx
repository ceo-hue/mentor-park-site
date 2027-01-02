import Link from "next/link";
import { useEffect, useState } from "react";
import { Orb } from "@/components/ui/Orb";
import { Dawn } from "@/components/ui/toggles/Marks";
import type { MyMentoring as Mentoring, MyRound } from "@/lib/mentoring/my-mentoring";
import s from "./plaza.module.css";
import g from "./grants.module.css";
import m from "./my.module.css";

/** MY의 '내 멘토링': 회차마다 멘토가 공유한 멘토링 일지와 일정을 펼쳐 본다 */
export function MyMentoring() {
  const [list, setList] = useState<Mentoring[]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    fetch("/mentoring/me/mentoring", { cache: "no-store", signal: stop.signal }).then(async r => {
      if (r.status === 401) return setList([]);
      if (!r.ok) throw Error();
      setList((await r.json()).mentoring); setError("");
    }).catch(() => { if (!stop.signal.aborted) setError("멘토링을 불러오지 못했습니다."); });
    return () => stop.abort();
  }, [attempt]);

  if (error) return <div className={m.none}><p role="alert">{error}</p><button className={s.cta} onClick={() => { setError(""); retry(n => n + 1); }}>다시 시도<Orb/></button></div>;
  if (!list) return <p role="status" className={m.none}>불러오는 중…</p>;
  if (!list.length) return <div className={m.none}><p>참여한 멘토링이 없습니다.</p><Link className={s.cta} href="/?tab=mentor">멘토 보기<Orb/></Link></div>;
  return list.map((p, i) => {
    // 처음에는 가장 최근 일지를 펼쳐 둔다
    const latest = i === 0 ? p.rounds.findLast(r => r.log)?.key : undefined;
    return <section key={p.id} className={m.program}>
      <h3 className={m.group}>{p.name}{p.done && <em>종료</em>}
        {p.mentor && <Link href={"/mentoring/mentors/" + p.mentor.slug} prefetch={false}>{p.mentor.name} 멘토<Orb small/></Link>}</h3>
      {p.rounds.length || p.files.length ? <ul className={m.rows}>
        {p.rounds.map(r => <Round key={r.key} round={r} sheet={p.sheet} first={r.key === latest}/>)}
        {p.files.map(f => <li key={f.id}><div className={m.head}><div className={m.line}>
          <span className={m.mark}>자료</span><span className={m.text}><strong>{f.name}</strong></span>
          <span className={m.links}>{f.preview && <a href={f.href} target="_blank" rel="noreferrer">미리 보기</a>}<a href={f.href + "?download=1"}>내려받기</a></span>
        </div></div></li>)}
      </ul> : <div className={m.none}><p>신청한 일정이 없습니다.</p>{p.sheet && <Link className={s.cta} href={p.sheet} prefetch={false}>일정 고르기<Orb/></Link>}</div>}
    </section>;
  });
}

function Round({ round: r, sheet, first }: { round: MyRound; sheet: string; first: boolean }) {
  const [open, setOpen] = useState(first);
  const folds = !!(r.log || r.state || r.place || r.link || r.note);
  const title = r.title || r.when || "멘토링";
  const inner = <>
    <span className={m.mark}>{r.name}</span>
    <span className={m.text}><strong>{title}</strong><span>{[title !== r.when && r.when.replaceAll(" ", "\u00a0"), r.mode, r.state || (!r.log && sheet && "일정 고르기")].filter(Boolean).join(" · ")}</span></span>
  </>;
  return <li data-on={open && folds || undefined}>
    <div className={m.head}>
      {folds ? <button type="button" className={m.line} aria-expanded={open} onClick={() => setOpen(!open)}>{inner}<span className={m.end}>{r.log && <b>일지</b>}<Dawn size={24}/></span></button>
        : sheet ? <Link className={m.line} href={sheet} prefetch={false}>{inner}<Orb small/></Link>
        : <div className={m.line}>{inner}</div>}
    </div>
    {open && folds && <div className={s.modal + " " + g.inside}><div>
      {r.log && <><h4 className={m.part}>멘토링 일지</h4><dl className={g.hosts + " " + m.log}>
        {r.log.covered && <div><dt>다룬 내용</dt><dd>{r.log.covered}</dd></div>}
        {r.log.next && <div><dt>다음 할 일</dt><dd>{r.log.next}</dd></div>}
      </dl></>}
      {(r.place || r.note) && <dl className={g.hosts + " " + m.log}>
        {r.place && <div><dt>장소</dt><dd>{r.place}</dd></div>}
        {r.note && <div><dt>안내</dt><dd>{r.note}</dd></div>}
      </dl>}
      {(r.link && r.state !== "완료" || r.request) && <div className={m.links}>
        {r.link && r.state !== "완료" && <a href={r.link} target="_blank" rel="noopener noreferrer">비대면 접속하기</a>}
        {r.request && <Link href={r.request} prefetch={false}>신청 내용 보기</Link>}
      </div>}
    </div></div>}
  </li>;
}
