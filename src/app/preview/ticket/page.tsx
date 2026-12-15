import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventRequest } from "@/app/events/[slug]/EventRequest";
import { GoldenTicket, TicketRow } from "@/app/events/[slug]/GoldenTicket";

export const metadata: Metadata = {
  title: "온에어플래닛 · 골든 티켓 미리보기",
  robots: { index: false, follow: false },
};

/** 행사 멘토 요청 티켓의 네 가지 모습 (개발 서버에서만 열린다) */
export default function TicketPreview() {
  if (process.env.NODE_ENV !== "development") notFound();
  const base = { total: 12, title: "Re:Start Up 한성", meta: "후속 비대면 멘토링 · 마감 12.24" };
  return (
    <main className="min-h-screen bg-[#16134d] px-5 py-10 text-white">
      <div className="mx-auto grid max-w-5xl gap-12 md:grid-cols-2">
        {[
          { name: "남은 티켓", el: <GoldenTicket {...base} kind="left" number={9} stack={8} label="남은 티켓 9장 / 12장" /> },
          { name: "요청 완료", el: <GoldenTicket {...base} kind="issued" number={3} issue label="내 티켓 3번" /> },
          { name: "대기", el: <GoldenTicket {...base} kind="waitlist" number={1} label="대기" /> },
          { name: "매진", el: <GoldenTicket {...base} kind="soldout" number={0} label="매진" /> },
        ].map((x) => (
          <section key={x.name}>
            <h2 className="mb-4 text-sm font-black text-[#ffd77a]">{x.name}</h2>
            {x.el}
          </section>
        ))}
      </div>
      <div className="mx-auto mt-10 max-w-5xl">
        <TicketRow left={9} total={12} />
      </div>
      {/* 행사 페이지의 실제 요청 칸 (요청하기는 'demo' 행사가 없어 막힌다) */}
      <div id="section" className="mx-auto mt-12 max-w-5xl">
        <EventRequest slug="demo" title="Re:Start Up 한성" subtitle="후속 비대면 멘토링" total={12} used={3} until="2026-12-24" untilLabel="12월 24일 (목)" closed={false} mentors={[]} submissionId="" />
      </div>
    </main>
  );
}
