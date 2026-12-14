import Link from "next/link";
import type { Metadata } from "next";
import type { PmfMember, PmfPublicMember } from "@/lib/mentoring/pmf";
import { pmfEligible, pmfEmailOf } from "@/lib/mentoring/pmf-access";
import { getStore } from "@/lib/mentoring/store";
import { historyOf, type History } from "@/lib/mentoring/network";
import { loadNetwork } from "@/lib/mentoring/network-data";
import { PmfHub, type PmfRequestView } from "../PmfHub";

export const dynamic = "force-dynamic";
// 링크가 곧 열쇠라 검색·다른 사이트로 주소가 새지 않게 한다
export const metadata: Metadata = { title: "PMF 인터뷰 네트워크 | 온에어플래닛", robots: { index: false, follow: false }, referrer: "no-referrer" };

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-xl px-5 pt-10">
      <section className="motion-surface overflow-hidden">
        <div className="holo relative flex h-20 items-end overflow-hidden px-6 pb-2" aria-hidden="true">
          <span className="font-display text-5xl leading-none text-white/90">PMF</span>
          <span className="dots absolute inset-0 opacity-40" />
        </div>
        <div className="p-6 text-center">
          <h1 className="text-xl font-black">{title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-mute">{children}</p>
          <Link href="/mentoring/pmf" className="mt-4 inline-flex min-h-10 items-center rounded-full bg-ink px-5 text-sm font-bold text-white hover:bg-planet-ink">PMF 네트워크 첫 화면</Link>
        </div>
      </section>
    </main>
  );
}

export default async function PmfHubPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const email = pmfEmailOf(token);
  if (!email) return <Notice title="링크가 만료되었습니다">개인 링크는 30일 동안 쓸 수 있습니다. 첫 화면에서 이메일을 적으면 새 링크를 보내 드립니다.</Notice>;
  const store = getStore();
  if (!store) return <Notice title="잠시 뒤 다시 열어 주세요">저장소가 연결되지 않았습니다.</Notice>;

  let members: PmfMember[];
  let requests: Awaited<ReturnType<typeof store.listPmfRequests>>;
  try {
    [members, requests] = await Promise.all([store.listPmfMembers(), store.listPmfRequests(email)]);
  } catch (error) {
    console.error(error);
    return <Notice title="PMF 네트워크를 준비하고 있습니다">곧 열립니다. 잠시 뒤 다시 열어 주세요.</Notice>;
  }
  const member = members.find((m) => m.email === email) ?? null;
  const prefill = member ? null : await pmfEligible(email);
  if (!member && !prefill) return <Notice title="참여할 수 없는 주소입니다">온에어플래닛 멘토링에 참여한 멘토·멘티만 PMF 네트워크에 들어올 수 있습니다.</Notice>;

  // 수락한 사이끼리만 연락처를 보낸다
  const otherOf = (r: { from_email: string; to_email: string }) => (r.from_email === email ? r.to_email : r.from_email);
  const connected = new Set(requests.filter((r) => r.status === "accepted").map(otherOf));
  const byEmail = new Map(members.map((m) => [m.email, m]));
  // 연결 기록: 공개를 켠 참여자끼리만 (메모는 보이지 않는다). 기록을 못 읽어도 화면은 연다
  const sharers = new Set(members.filter((m) => m.share_history && m.status === "active").map((m) => m.email));
  const net = member ? await loadNetwork(store).catch((e) => (console.error("[pmf network]", e), null)) : null;
  const historyFor = (who: string): History | null => (net ? historyOf(net, who, (k) => sharers.has(k), () => false) : null);
  const canSeeHistories = Boolean(member?.share_history);
  const pub = (m: PmfMember): PmfPublicMember => ({
    id: m.id, kind: m.kind, name: m.name, company: m.company, title: m.title, item: m.item, target: m.target,
    career: m.career, ask: m.ask, offer: m.offer, formats: m.formats ?? [], created_at: m.created_at,
    contact: connected.has(m.email) ? { email: m.email, phone: m.phone } : null,
    history: canSeeHistories && m.share_history ? historyFor(m.email) : null,
  });
  const others = members.filter((m) => m.email !== email && m.status === "active").map(pub);
  const views: PmfRequestView[] = requests.map((r) => {
    const o = byEmail.get(otherOf(r));
    return { id: r.id, sent: r.from_email === email, status: r.status, message: r.message, reply: r.reply, created_at: r.created_at, decided_at: r.decided_at, other: o ? pub(o) : null };
  });

  return (
    <PmfHub
      token={token}
      email={email}
      me={member}
      prefill={prefill ? { ...prefill } : null}
      members={others}
      requests={views}
      myHistory={member ? historyFor(email) : null}
    />
  );
}
