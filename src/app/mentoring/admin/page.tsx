import type { Metadata } from "next";
import { getStore } from "@/lib/mentoring/store";
import { adminEnabled, isAdmin } from "@/lib/mentoring/auth";
import { SLOT_HOURS, STATUS_LABEL, dateLabel, slotLabel, todayKST, type Booking } from "@/lib/mentoring/config";
import { adminLogout, cancelBooking, confirmBooking, declineBooking, toggleDay, toggleSlot } from "../actions";
import { LoginForm } from "./LoginForm";
import { defaultMentor, findMentor, mentors } from "@/content/mentors";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "멘토링 관리 | 온에어플래닛", robots: { index: false, follow: false } };

const DOW = ["일", "월", "화", "수", "목", "금", "토"];

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-6xl px-5 pt-8 md:px-8">{children}</main>;
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ m?: string; mentor?: string }> }) {
  if (!adminEnabled()) {
    return (
      <Shell>
        <div className="motion-surface mx-auto max-w-md p-8 text-center">
          <p className="text-lg font-black">관리 화면이 아직 설정되지 않았습니다</p>
          <p className="mt-2 text-sm text-mute">Vercel 환경 변수에 ADMIN_PASSWORD를 등록하면 열립니다.</p>
        </div>
      </Shell>
    );
  }
  if (!(await isAdmin())) {
    return (
      <Shell>
        <div className="motion-surface mx-auto max-w-md overflow-hidden">
          <div className="holo relative flex h-20 items-end overflow-hidden px-6 pb-2" aria-hidden="true">
            <span className="font-display text-5xl leading-none text-white/90">MENTOR</span>
            <span className="dots absolute inset-0 opacity-40" />
          </div>
          <div className="p-6">
            <p className="motion-kicker">멘토 전용</p>
            <h1 className="mt-1 text-xl font-black">멘토링 관리</h1>
            <LoginForm />
          </div>
        </div>
      </Shell>
    );
  }

  const store = getStore();
  if (!store) {
    return (
      <Shell>
        <div className="motion-surface p-8 text-center">
          <p className="text-lg font-black">예약 저장소(Supabase)가 연결되지 않았습니다</p>
          <p className="mt-2 text-sm text-mute">SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY를 환경 변수에 등록해 주세요.</p>
        </div>
      </Shell>
    );
  }

  const sp = await searchParams;
  const mentor = findMentor(sp.mentor) ?? defaultMentor;
  const [bookings, avail] = await Promise.all([store.listBookings(mentor.slug), store.listAvailability(mentor.slug)]);
  const today = todayKST();
  const pending = bookings.filter((b) => b.status === "requested");
  const upcoming = bookings.filter((b) => b.status === "confirmed" && b.date >= today);
  const past = bookings.filter((b) => !(b.status === "requested") && !(b.status === "confirmed" && b.date >= today));

  // 가능 시간 관리 달력: 이번 달부터 3개월
  const m = sp.m;
  const months = Array.from({ length: 3 }, (_, i) => {
    const [y, mo] = today.split("-").map(Number);
    const d = new Date(Date.UTC(y, mo - 1 + i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
  const month = m && months.includes(m) ? m : months[0];
  const [yy, mm] = month.split("-").map(Number);
  const firstDow = new Date(Date.UTC(yy, mm - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const openSet = new Set(avail.map((a) => `${a.date}-${a.hour}`));
  const bookedMap = new Map<string, Booking>();
  for (const b of bookings) if (b.status === "requested" || b.status === "confirmed") bookedMap.set(`${b.date}-${b.hour}`, b);

  return (
    <Shell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="motion-kicker">멘토 전용</p>
          <h1 className="motion-heading mt-1">
            <span className="title-gradient">멘토링 관리</span>
          </h1>
        </div>
        <form action={adminLogout}>
          <button className="rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-bold text-mute hover:text-ink">로그아웃</button>
        </form>
      </div>

      {/* 멘토 선택 */}
      <nav className="mt-5 flex flex-wrap gap-2" aria-label="관리할 멘토">
        {mentors.map((x) => {
          const on = x.slug === mentor.slug;
          return (
            <a
              key={x.slug}
              href={`?mentor=${x.slug}`}
              className={`flex items-center gap-2.5 rounded-2xl border py-1.5 pl-1.5 pr-4 text-sm font-bold ${on ? "border-ink bg-ink text-white" : "border-ink/10 bg-white text-mute hover:text-ink"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={x.photo} alt="" width={600} height={800} className="h-9 w-7 rounded-md object-cover" />
              {x.name} 멘토
            </a>
          );
        })}
      </nav>

      {/* 확인 대기 */}
      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-lg font-black">
          확인 대기 <span className="rounded-full bg-planet px-2.5 py-0.5 text-sm text-white">{pending.length}</span>
        </h2>
        {pending.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-white px-4 py-6 text-center text-sm text-mute">새 신청이 없습니다.</p>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {pending.map((b) => (
              <BookingCard key={b.id} b={b} actionable />
            ))}
          </div>
        )}
      </section>

      {/* 확정된 일정 */}
      <section className="mt-10">
        <h2 className="text-lg font-black">확정된 일정 ({upcoming.length})</h2>
        {upcoming.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-white px-4 py-6 text-center text-sm text-mute">확정된 일정이 없습니다.</p>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {upcoming.map((b) => (
              <BookingCard key={b.id} b={b} cancellable />
            ))}
          </div>
        )}
      </section>

      {/* 가능 시간 관리 */}
      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black">{mentor.name} 멘토 가능 시간 관리</h2>
          <nav className="flex gap-1.5">
            {months.map((mo) => (
              <a key={mo} href={`?mentor=${mentor.slug}&m=${mo}`} className={`rounded-full px-3 py-1 text-xs font-bold ${mo === month ? "bg-ink text-white" : "border border-ink/15 bg-white text-mute"}`}>
                {Number(mo.slice(0, 4))}. {Number(mo.slice(5))}월
              </a>
            ))}
          </nav>
        </div>
        <p className="mt-1 text-xs text-mute">시간 칸을 누르면 열리고(파랑) 닫힙니다. 신청이 있는 칸은 닫을 수 없습니다. ‘하루 열기’로 14~18시를 한 번에 엽니다.</p>
        <div className="mt-3 grid grid-cols-7 gap-1.5 text-center font-mono text-[11px] text-mute">
          {DOW.map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <div className="mt-1.5 grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstDow }, (_, i) => (
            <div key={`e${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const date = `${month}-${String(i + 1).padStart(2, "0")}`;
            const isPast = date < today;
            const openCount = SLOT_HOURS.filter((h) => openSet.has(`${date}-${h}`)).length;
            return (
              <div key={date} className={`rounded-xl border p-1.5 ${isPast ? "border-transparent bg-white/50 opacity-50" : "border-ink/10 bg-white"}`}>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold">{i + 1}</span>
                  {!isPast && (
                    <form action={toggleDay}>
                      <input type="hidden" name="mentor" value={mentor.slug} />
                      <input type="hidden" name="date" value={date} />
                      <input type="hidden" name="open" value={openCount === SLOT_HOURS.length ? "0" : "1"} />
                      <button className="text-[10px] font-bold text-planet-ink hover:underline">{openCount === SLOT_HOURS.length ? "하루 닫기" : "하루 열기"}</button>
                    </form>
                  )}
                </div>
                <div className="mt-1 grid grid-cols-2 gap-1">
                  {SLOT_HOURS.map((h) => {
                    const key = `${date}-${h}`;
                    const open = openSet.has(key);
                    const bk = bookedMap.get(key);
                    if (bk)
                      return (
                        <span key={h} title={`${bk.org} ${bk.name}`} className={`rounded-md px-1 py-0.5 text-center text-[10px] font-bold text-white ${bk.status === "confirmed" ? "bg-[#1d7a4a]" : "bg-[#c0782f]"}`}>
                          {h}시
                        </span>
                      );
                    return (
                      <form key={h} action={toggleSlot}>
                        <input type="hidden" name="mentor" value={mentor.slug} />
                        <input type="hidden" name="date" value={date} />
                        <input type="hidden" name="hour" value={h} />
                        <input type="hidden" name="open" value={open ? "0" : "1"} />
                        <button disabled={isPast} className={`w-full rounded-md px-1 py-0.5 text-[10px] font-bold ${open ? "bg-[#3a74e0] text-white" : "bg-sky-0 text-mute hover:bg-sky-1"}`}>
                          {h}시
                        </button>
                      </form>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-2 flex flex-wrap gap-4 text-xs text-mute">
          <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded bg-[#3a74e0]" />열림</span>
          <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded bg-[#c0782f]" />신청 대기</span>
          <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded bg-[#1d7a4a]" />확정</span>
        </p>
      </section>

      {/* 지난 기록 */}
      {past.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-black">지난 기록 · 거절 · 취소 ({past.length})</h2>
          <ul className="mt-3 divide-y divide-ink/10 rounded-2xl bg-white text-sm">
            {past.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-3 px-4 py-2.5">
                <span className="font-mono text-xs text-mute">
                  {dateLabel(b.date)} {b.hour}시
                </span>
                <b>{b.org}</b>
                <span className="text-mute">{b.name}</span>
                <span className="ml-auto text-xs font-bold text-mute">{STATUS_LABEL[b.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Shell>
  );
}

function BookingCard({ b, actionable, cancellable }: { b: Booking; actionable?: boolean; cancellable?: boolean }) {
  return (
    <div className="motion-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-planet-ink">
            {dateLabel(b.date)} · {slotLabel(b.hour)}
          </p>
          <p className="mt-0.5 text-lg font-black">
            {b.org} <span className="text-sm font-bold text-mute">{b.name}</span>
          </p>
          <p className="text-xs text-mute">
            {b.phone} · {b.email}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-sky-1 px-2.5 py-0.5 text-[11px] font-bold text-planet-ink">{STATUS_LABEL[b.status]}</span>
      </div>
      {b.message && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-sky-0 p-3 text-sm">{b.message}</p>}
      {(actionable || cancellable) && (
        <form className="mt-3 space-y-2">
          <input type="hidden" name="id" value={b.id} />
          <textarea
            name="note"
            rows={2}
            defaultValue={b.mentor_note}
            placeholder="멘티에게 보낼 메모 (장소, 준비물 등 · 선택)"
            className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink"
          />
          <div className="flex gap-2">
            {actionable && (
              <>
                <button formAction={confirmBooking} className="flex-1 rounded-full bg-ink py-2 text-sm font-bold text-white hover:bg-planet-ink">
                  확정
                </button>
                <button formAction={declineBooking} className="flex-1 rounded-full border border-ink/15 bg-white py-2 text-sm font-bold text-mute hover:text-ink">
                  거절 (다른 시간 요청)
                </button>
              </>
            )}
            {cancellable && (
              <button formAction={cancelBooking} className="rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-bold text-mute hover:text-[#b33d3d]">
                예약 취소
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
