"use client";

import { Saturn } from "@/components/ui/toggles/Marks";
import { useState, useTransition } from "react";
import type { History } from "@/lib/mentoring/network";
import { NetworkHistory } from "../NetworkHistory";
import { DeleteLinkButton, NetworkLinkForm, type NetOption } from "../NetworkLinkForm";
import { mentorNetworkView } from "../network-actions";

type View = { error?: string; history?: History; knownBy?: string[]; from?: string; options?: NetOption[] };

/** 고객 상세: 온에어플래닛 안에서 이 사람이 어떤 프로그램에 참여했고 누구를 만났고 누구 소개로 왔는지 */
export function ContactNetwork({ mentor, email }: { mentor: string; email: string }) {
  const [view, setView] = useState<View | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const load = () =>
    start(async () => {
      setView(await mentorNetworkView(mentor, email));
    });

  return (
    <div className="rounded-2xl border border-ink/10 p-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) load();
        }}
        className="flex w-full items-center justify-between gap-2 text-left text-xs font-black text-mute"
      >
        온에어플래닛 연결 기록
        <span className="flex items-center gap-1.5 text-xs font-bold text-planet-ink">{open ? "접기" : "보기"}<Saturn size={18} /></span>
      </button>
      {open && (
        <div className="mt-2 grid gap-3">
          {pending && !view && <p className="text-xs text-mute" role="status">불러오는 중…</p>}
          {view?.error && <p className="text-xs text-mute">{view.error}</p>}
          {view?.history && (
            <>
              <NetworkHistory history={view.history} knownBy={view.knownBy} introAction={(id) => <DeleteLinkButton id={id} />} />
              {view.from && view.options && <NetworkLinkForm from={view.from} fromName={view.history.node.name} options={view.options} defaultVia={`mentor:${mentor}`} />}
            </>
          )}
        </div>
      )}
    </div>
  );
}
