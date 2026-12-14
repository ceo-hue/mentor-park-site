"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addNetworkLink, deleteNetworkLink } from "./network-actions";
import { T } from "./ui";

export type NetOption = { value: string; label: string; group: "멘토" | "사람" };

const FIELD = "mt-1 block w-full min-w-0 rounded-xl border border-ink/15 bg-white px-3 py-2 text-base outline-none focus:border-planet-ink";

function Options({ options }: { options: NetOption[] }) {
  return (
    <>
      {(["멘토", "사람"] as const).map((g) => {
        const list = options.filter((o) => o.group === g);
        return list.length ? (
          <optgroup key={g} label={g}>
            {list.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </optgroup>
        ) : null;
      })}
    </>
  );
}

/** 이 사람(from)과 누군가를 누구의 소개로 연결했는지 적는다 */
export function NetworkLinkForm({ from, fromName, options, defaultVia = "" }: { from: string; fromName: string; options: NetOption[]; defaultVia?: string }) {
  const router = useRouter();
  const [to, setTo] = useState("");
  const [via, setVia] = useState(defaultVia);
  const [viaName, setViaName] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const targets = options.filter((o) => o.value !== from);

  return (
    <form
      className="rounded-2xl border border-dashed border-ink/20 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await addNetworkLink({ a: from, b: to, via: via === "__name" ? "" : via, viaName: via === "__name" ? viaName : "", note });
          setMsg({ ok: r.ok, text: r.error ?? r.message ?? "" });
          if (r.ok) {
            setTo("");
            setNote("");
            setViaName("");
            router.refresh();
          }
        });
      }}
    >
      <p className={T.strong}>소개 기록 남기기</p>
      <p className={`mt-1 ${T.small} text-mute`}>{fromName}님이 누구와, 누구의 소개로 연결됐는지 적어 두면 다음에 이 사람을 모르는 사람도 알 수 있습니다.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className={`block ${T.small} font-bold`}>
          연결된 상대
          <select required value={to} onChange={(e) => setTo(e.target.value)} className={FIELD}>
            <option value="">골라 주세요</option>
            <Options options={targets} />
          </select>
        </label>
        <label className={`block ${T.small} font-bold`}>
          소개한 사람
          <select value={via} onChange={(e) => setVia(e.target.value)} className={FIELD}>
            <option value="">없음 (직접 만남)</option>
            <Options options={options} />
            <option value="__name">목록에 없는 사람 (이름 적기)</option>
          </select>
        </label>
        {via === "__name" && (
          <label className={`block ${T.small} font-bold sm:col-span-2`}>
            소개한 사람 이름
            <input value={viaName} onChange={(e) => setViaName(e.target.value)} maxLength={80} placeholder="예: 한성대 창업지원단 김○○ 매니저" className={FIELD} />
          </label>
        )}
        <label className={`block ${T.small} font-bold sm:col-span-2`}>
          메모 (선택)
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="예: IR 자료 검토를 부탁하며 연결" className={FIELD} />
        </label>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 ${T.small} font-semibold ${msg.ok ? "text-planet-ink" : "text-[#b33d3d]"}`}>{msg.text}</p>}
      <button type="submit" disabled={pending || !to} className="mt-3 rounded-full bg-planet-ink px-4 py-2 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60">
        {pending ? "남기는 중…" : "소개 기록 남기기"}
      </button>
    </form>
  );
}

export function DeleteLinkButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!confirm("이 소개 기록을 지울까요?")) return;
        start(async () => {
          const r = await deleteNetworkLink(id);
          if (r.error) alert(r.error);
          else router.refresh();
        });
      }}
      className={`shrink-0 rounded-full border border-ink/15 px-2.5 py-0.5 ${T.caption} text-mute hover:border-[#b33d3d] hover:text-[#b33d3d] disabled:opacity-50`}
    >
      지우기
    </button>
  );
}
