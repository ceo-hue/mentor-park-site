import type { Metadata } from "next";
import { PmfLinkForm } from "./PmfLinkForm";

export const metadata: Metadata = {
  title: "PMF 인터뷰 네트워크 | 온에어플래닛",
  description: "온에어플래닛 멘토링에 참여한 멘토·멘티끼리 서로의 경력과 아이템을 보고 시장성 확인(PMF) 인터뷰를 요청합니다.",
};

const STEPS = [
  { t: "개인 링크 받기", d: "멘토링에 참여한 이메일로 30일 동안 쓰는 개인 링크를 보내 드립니다." },
  { t: "참여 동의·프로필", d: "아이템, 타깃 고객, 상세 경력을 적고 공개에 동의하면 참여자 목록에 올라갑니다." },
  { t: "경력 보고 요청", d: "다른 참여자의 경력과 아이템을 보고, 내 아이템의 시장성을 물어볼 인터뷰를 요청합니다." },
  { t: "수락하면 연결", d: "상대가 수락하면 두 사람에게 서로의 이메일·연락처를 메일로 알려 드립니다." },
];

export default function PmfLandingPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 pt-10 md:px-8">
      <section className="motion-surface overflow-hidden">
        <div className="holo relative flex h-20 items-end overflow-hidden px-6 pb-2" aria-hidden="true">
          <span className="font-display text-5xl leading-none text-white/90">PMF</span>
          <span className="dots absolute inset-0 opacity-40" />
        </div>
        <div className="p-6 md:p-8">
          <p className="motion-kicker">멘토·멘티 상호 PMF 검증</p>
          <h1 className="mt-2 text-2xl font-black">PMF 인터뷰 네트워크</h1>
          <p className="mt-3 text-sm leading-relaxed text-mute">
            온에어플래닛 멘토링에 참여한 멘토·멘티끼리 서로의 고객이 되어 아이디어의 시장성을 확인하는 곳입니다.
            참여에 동의한 사람끼리만 프로필이 보이고, 연락처는 인터뷰를 수락한 두 사람에게만 공개됩니다.
          </p>
          <ol className="mt-5 grid gap-2 sm:grid-cols-2">
            {STEPS.map((s, i) => (
              <li key={s.t} className="rounded-2xl bg-sky-0 px-4 py-3">
                <p className="text-sm font-black"><span className="mr-1.5 font-display text-planet-ink">0{i + 1}</span>{s.t}</p>
                <p className="mt-1 text-xs leading-relaxed text-mute">{s.d}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 rounded-2xl border border-ink/10 bg-white p-4">
            <p className="text-sm font-black">개인 링크 받기</p>
            <p className="mt-1 text-xs text-mute">멘토링 신청·참가 때 쓴 이메일을 적어 주세요.</p>
            <PmfLinkForm />
          </div>
        </div>
      </section>
    </main>
  );
}
