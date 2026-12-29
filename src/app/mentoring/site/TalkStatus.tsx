"use client";

import { useState, useTransition } from "react";
import { setTalkStatus } from "./talk-actions";

const plain = "rounded-full border border-ink/15 px-4 py-1.5 text-sm font-bold disabled:opacity-60";

/** 숨기기, 다시 공개, 신고 지우기 */
export function TalkStatus({ target, id, hidden, reported }: { target: "post" | "reply"; id: string; hidden: boolean; reported: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const act = (next: "public" | "hidden") => start(async () => { setError((await setTalkStatus(target, id, next)).error ?? ""); });
  return <>
    {hidden ? <button disabled={pending} onClick={() => act("public")} className="rounded-full bg-planet-ink px-4 py-1.5 text-sm font-bold text-white disabled:opacity-60">다시 공개</button>
      : <button disabled={pending} onClick={() => act("hidden")} className={plain}>숨기기</button>}
    {!hidden && reported && <button disabled={pending} onClick={() => act("public")} className={plain}>문제없음</button>}
    {error && <span role="alert" className="self-center text-sm font-bold text-[#a3261f]">{error}</span>}
  </>;
}
