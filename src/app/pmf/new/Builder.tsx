"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { loginHref, signupHref } from "@/components/member/useMember";
import { FIELDS, STAGES, type Field, type Stage } from "@/lib/pmf/showroom";
import { Cover } from "../_ui/Cover";
import { tone } from "../_ui/Shell";
import { ERRORS, postShowroom, useMyPosts, type MinePost } from "../useShowroom";

const empty = Object.fromEntries(Object.keys(FIELDS).map(k => [k, ""])) as Record<Field, string>;
const ORDER: Field[] = ["title", "tagline", "who", "when", "how", "price", "region"];
const OPTIONAL = new Set<Field>(["price", "region"]);

/** 상세페이지 만들기: 빈칸을 채우면 오른쪽에 상세페이지가 바로 그려진다 */
export function Builder({ edit }: { edit: string }) {
  const mine = useMyPosts();
  const editing = edit ? mine?.posts.find(p => p.id === edit) : undefined;
  if (mine === undefined) return <p className="py-16 text-[#c9cfe6]">불러오는 중…</p>;
  if (mine === null) return (
    <div className="mx-auto max-w-lg py-20 text-center">
      <h1 className="text-2xl font-black">로그인하고 아이디어를 올려 주세요</h1>
      <p className="mt-3 text-sm text-[#c9cfe6]">아이디어 상세페이지는 기업 회원(예비창업 포함)이 올릴 수 있어요. 가입은 바로 돼요.</p>
      <div className="mt-6 flex justify-center gap-3">
        <Link href={loginHref} className="rounded-full px-5 py-2.5 text-sm font-bold text-[#0b0820]" style={{ background: tone }}>로그인</Link>
        <Link href={`${signupHref}?as=company`} className="rounded-full border border-white/30 px-5 py-2.5 text-sm font-bold">기업 회원가입</Link>
      </div>
    </div>
  );
  if (mine.role !== "company" && mine.role !== "admin") return (
    <p className="mx-auto max-w-lg py-20 text-center text-[#c9cfe6]">아이디어는 기업 회원(예비창업 포함)이 올릴 수 있어요. 멘토는 각 상세페이지에 한마디를 남길 수 있어요.</p>
  );
  return <Form key={editing?.id ?? "new"} editing={editing} />;
}

function Form({ editing }: { editing?: MinePost }) {
  const router = useRouter();
  const [form, setForm] = useState(() => editing ? Object.fromEntries(ORDER.map(k => [k, editing[k] ?? ""])) as Record<Field, string> : empty);
  const [stage, setStage] = useState<Stage>(editing?.stage ?? "idea");
  const [error, setError] = useState<{ field?: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  if (done) return (
    <div className="mx-auto max-w-lg py-20 text-center">
      <h1 className="text-2xl font-black">{editing ? "고쳐 올렸어요" : "아이디어를 올렸어요"}</h1>
      <p className="mt-3 text-sm text-[#c9cfe6]">{editing ? "내용이 바뀌었으면 새 버전으로 응답을 다시 모아요. 이전 버전 점수와 비교할 수 있어요." : "운영자가 확인하면 쇼룸에 공개되고, 회원들의 경험 응답이 모이기 시작해요."}</p>
      <div className="mt-6 flex justify-center gap-3">
        {editing?.status === "public" && <Link href={`/pmf/${done}`} className="rounded-full px-5 py-2.5 text-sm font-bold text-[#0b0820]" style={{ background: tone }}>상세페이지 보기</Link>}
        <Link href="/pmf" className="rounded-full border border-white/30 px-5 py-2.5 text-sm font-bold">쇼룸으로</Link>
      </div>
    </div>
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const missing = ORDER.find(k => !OPTIONAL.has(k) && form[k].trim().length < 2);
    if (missing) { setError({ field: missing, text: `${FIELDS[missing].label}을(를) 채워 주세요.` }); return; }
    setBusy(true); setError(null);
    const r = await postShowroom({ action: "post", id: editing?.id, stage, ...form });
    setBusy(false);
    if (r.ok && r.id) { setDone(r.id); router.refresh(); return; }
    if (r.error === "missing" && r.field) { setError({ field: r.field, text: `${FIELDS[r.field as Field]?.label ?? "단계"}을(를) 확인해 주세요.` }); return; }
    setError({ text: ERRORS[r.error ?? ""] ?? "올리지 못했어요. 잠시 뒤 다시 시도해 주세요." });
  }

  const preview = { id: editing?.id ?? (form.title || "new"), title: form.title || FIELDS.title.hint };
  return (
    <div className="grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,.9fr)]">
      <form onSubmit={submit} noValidate>
        <p className="font-mono text-xs tracking-[.25em]" style={{ color: tone }}>IDEA DETAIL PAGE</p>
        <h1 className="mt-2 text-3xl font-black">{editing ? "아이디어 고치기" : "아이디어 상세페이지 만들기"}</h1>
        <p className="mt-2 text-sm text-[#c9cfe6]">빈칸을 채우면 상세페이지가 만들어져요. 회원들은 이 페이지를 보고 PMF 세 질문에 자기 경험으로 답해요.</p>

        <fieldset className="mt-7">
          <legend className="text-sm font-bold">지금 단계</legend>
          <div className="mt-2 flex gap-2">
            {(Object.keys(STAGES) as Stage[]).map(s => (
              <label key={s} className={`cursor-pointer rounded-full border px-4 py-2 text-sm font-semibold ${stage === s ? "border-white bg-white text-[#0b0820]" : "border-white/25 text-[#c9cfe6]"}`}>
                <input type="radio" name="stage" value={s} checked={stage === s} onChange={() => setStage(s)} className="sr-only" />{STAGES[s]}
              </label>
            ))}
          </div>
        </fieldset>

        {ORDER.map(key => {
          const f = FIELDS[key];
          const long = key === "how";
          const id = `idea-${key}`;
          return (
            <div key={key} className="mt-5">
              <label htmlFor={id} className="flex items-baseline justify-between text-sm font-bold">
                <span>{f.label}{OPTIONAL.has(key) && <span className="ml-1 font-normal text-[#a9b2cf]">(선택)</span>}</span>
                <span className="text-xs font-normal text-[#a9b2cf]">{form[key].length}/{f.max}</span>
              </label>
              {long
                ? <textarea id={id} rows={4} maxLength={f.max} value={form[key]} placeholder={f.hint} aria-invalid={error?.field === key}
                    onChange={e => setForm({ ...form, [key]: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-white/20 bg-white/[.06] px-3.5 py-2.5 text-[15px] placeholder:text-white/30 focus:border-white/60 focus:outline-none" />
                : <input id={id} maxLength={f.max} value={form[key]} placeholder={f.hint} aria-invalid={error?.field === key}
                    onChange={e => setForm({ ...form, [key]: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-white/20 bg-white/[.06] px-3.5 py-2.5 text-[15px] placeholder:text-white/30 focus:border-white/60 focus:outline-none" />}
              {error?.field === key && <p role="alert" className="mt-1 text-sm text-[#ffb0b8]">{error.text}</p>}
            </div>
          );
        })}
        {error && !error.field && <p role="alert" className="mt-4 text-sm text-[#ffb0b8]">{error.text}</p>}
        <button disabled={busy} className="mt-8 inline-flex min-h-12 items-center rounded-full px-7 text-sm font-bold text-[#0b0820] disabled:opacity-60" style={{ background: tone }}>
          {busy ? "올리는 중…" : editing ? "고쳐 올리기" : "상세페이지 올리기"}
        </button>
        <p className="mt-3 text-xs text-[#a9b2cf]">처음 올린 아이디어는 운영자가 확인한 뒤 공개돼요. 연락처는 적지 마세요.</p>
      </form>

      <aside aria-label="미리보기" className="lg:sticky lg:top-6 lg:self-start">
        <p className="mb-2 text-xs font-bold text-[#a9b2cf]">미리보기</p>
        <div className="overflow-hidden rounded-3xl border border-white/15 bg-white/[.04]">
          <Cover id={preview.id} stage={stage} region={form.region} title={preview.title} big />
          <div className="p-5">
            <p className="text-[15px] font-semibold">{form.tagline || FIELDS.tagline.hint}</p>
            <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
              {(["who", "when", "price"] as Field[]).map(k => (
                <div key={k}><dt className="text-xs text-[#a9b2cf]">{FIELDS[k].label}</dt><dd className="mt-0.5 font-semibold">{form[k] || <span className="text-white/35">{FIELDS[k].hint}</span>}</dd></div>
              ))}
            </dl>
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-[#c9cfe6]">{form.how || FIELDS.how.hint}</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
