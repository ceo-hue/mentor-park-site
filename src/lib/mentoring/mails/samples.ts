import type { Booking } from "../config";
import { mentorOf, type MailType } from "./layout";
import { captureMails } from "./send";
import { mailDecision, mailGroupJoined, mailNewRequest, mailReminder } from "./booking";
import { buildInvite } from "./invite";
import { mailReport } from "./notice";
import { buildCampaign } from "./campaign";
import { emptyCampaign } from "../campaign";
import { mailPmfRequest } from "./pmf";
import { mailEventMentorMatched, mailEventRequestCancelled, mailNewInquiry } from "./inquiry";
import { companyLinkMail } from "./company";

/** 관리 화면 '메일 견본': 실제 메일 함수로 예시 메일을 그린다 (보내지 않는다). 이름·연락처는 모두 가상 값 */

export type MailSample = { id: string; type: MailType; label: string; subject: string; html: string };

const day = (offset: number) => new Date(Date.now() + 9 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);

export async function mailSamples(mentor: string, qrDataUrl: string): Promise<MailSample[]> {
  const b: Booking = {
    id: "sample", token: "sample", mentor, date: day(1), hour: 14, meeting_mode: "in_person",
    name: "홍길동", org: "예시 스타트업", email: "mentee@example.com", phone: "010-0000-0000",
    message: "초기 고객 인터뷰 방법이 궁금합니다.", status: "confirmed", mentor_note: "준비물: 노트북, IR 자료 초안",
    meeting_place: "서울 관악구 ○○로 12, 3층 회의실", meeting_link: "", project: "sample", session_no: 1,
    session_done: false, created_at: "", decided_at: null,
  };
  const project = { name: "예시 창업 프로그램", intro: "", mail: null };
  const url = "https://onairplanet.com/mentoring";
  const out: MailSample[] = [];
  const add = async (id: string, type: MailType, label: string, fn: () => Promise<unknown>) => {
    const [m] = await captureMails(fn);
    if (m) out.push({ id, type, label, subject: m.subject, html: m.html.replace(/cid:[\w-]+/g, qrDataUrl) });
  };
  const html = (id: string, type: MailType, label: string, subject: string, h: string) => out.push({ id, type, label, subject, html: h.replace(/cid:[\w-]+/g, qrDataUrl) });

  // 안내형
  const invite = buildInvite({
    mentor, to: "", name: "홍길동", org: "예시 스타트업", projectName: project.name, intro: "이번 프로그램은 팀별 2회차 멘토링으로 진행됩니다.\n아래 신청 페이지에서 회차별로 원하는 시간을 골라 주세요.",
    sessions: [{ no: 1, mode: "in_person", title: "아이템 진단과 고객 정의", period: "12. 8. ~ 12. 12." }, { no: 2, mode: "remote", title: "IR 자료 점검", period: "12. 15. ~ 12. 19." }],
    url, password: "1234", qr: Buffer.from(""),
  });
  html("invite", "guide", "초대 · 일정 신청 안내", invite.subject, invite.html);
  await add("confirmed", "guide", "예약 확정", () => mailDecision(b, url, false, project));
  await add("reminder", "guide", "전날 알림", () => mailReminder(b, url, project));
  await add("group", "guide", "그룹 멘토링 확정", () =>
    mailGroupJoined({ mentor, to: "", name: "홍길동", projectName: project.name, groupMode: "session", groups: [{ name: "A그룹", when: "12월 10일 (수) 14:00", mode: "in_person", place: "서울 관악구 ○○로 12", mentors: [mentorOf({ mentor }).name] }] })
  );
  await add("report", "guide", "기관 진행 현황 보고", () =>
    mailReport({
      mentor, to: "", managerCall: "김담당 매니저님", asOf: "12월 7일", url,
      report: {
        name: project.name, sessions: 2,
        rows: [
          { name: "홍길동", company: "예시 스타트업", sessions: [{ state: "done", date: day(-3) }, { state: "confirmed", date: day(5) }] },
          { name: "김예시", company: "샘플랩", sessions: [{ state: "requested", date: day(2) }, { state: "none" }] },
        ],
        totals: { teams: 2, slots: 4, booked: 3, confirmed: 2, done: 1 },
      },
      files: [
        { name: "홍길동", company: "예시 스타트업", files: [{ name: "IR 자료 최종본.pdf", size: 2_400_000, url }, { name: "1회차 멘토링 결과.hwpx", size: 180_000, url }] },
        { name: "김예시", company: "샘플랩", files: [{ name: "사업계획서 수정본.docx", size: 520_000, url }] },
      ],
    })
  );

  // 소식형
  const webzine = await buildCampaign(
    {
      kind: "webzine", subject: "", message: "이번 달 극·초기 스타트업에 도움이 될 소식을 모았습니다.", promo: true,
      webzine: { title: "12월 웹진", intro: "", articles: [{ title: "첫 고객 인터뷰, 무엇부터 물을까", body: "고객이 겪는 문제를 먼저 묻고, 우리 제품 이야기는 마지막에 합니다.", link: url }, { title: "IR 자료 한 장 요약법", body: "문제 · 해결 · 시장 · 팀을 한 장에 담는 연습을 해 보세요.", link: "" }] },
      proposal: { offerId: "" }, qr: { url, label: "" }, docs: { ids: [] }, request: { items: [], due: "" },
    },
    { mentor, call: "홍길동 대표님" },
    { site: "https://onairplanet.com", unsubscribe: `${url}/unsubscribe/sample` }
  );
  html("webzine", "news", "웹진 (광고)", webzine.subject, webzine.html);
  const qr = await buildCampaign(
    { kind: "qr", subject: "", message: "말씀드린 신청 페이지 링크를 보내 드립니다.", promo: false, webzine: { title: "", intro: "", articles: [] }, proposal: { offerId: "" }, qr: { url, label: "멘토링 신청 페이지" }, docs: { ids: [] }, request: { items: [], due: "" } },
    { mentor, call: "홍길동 대표님" },
    { site: "https://onairplanet.com" },
    Buffer.from("x")
  );
  html("qr", "news", "링크·QR", qr.subject, qr.html);
  const docs = await buildCampaign(
    emptyCampaign("docs"),
    { mentor, call: "김담당 매니저님" },
    { site: "https://onairplanet.com" },
    undefined,
    undefined,
    [{ name: "온에어플래닛_회사소개서.pdf", size: 2_400_000, url: "https://onairplanet.com/mentoring/documents" }, { name: "멘토_이력서.pdf", size: 380_000, url: "https://onairplanet.com/mentoring/documents" }],
    day(30)
  );
  html("docs", "news", "서류 보내기 (자료 요청 회신)", docs.subject, docs.html);
  const request = await buildCampaign(
    { ...emptyCampaign("request"), request: { items: ["사업계획서", "IR 자료(피치덱)", "사업자등록증"], due: day(7) } },
    { mentor, call: "홍길동 대표님" },
    { site: "https://onairplanet.com" }
  );
  html("request", "news", "자료 요청", request.subject, request.html);

  await add("event-request-cancelled", "guide", "행사 멘토 요청 취소 · 재신청 안내", () =>
    mailEventRequestCancelled(
      { mentor, kind: "mentoring", name: "홍길동", organization: "예시 스타트업", email: "mentee@example.com", phone: "", message: "", details: { eventName: "비대면 멘토링 데이 · 12월" } },
      { eventUrl: `${url}/events/sample?redo=sample#request`, reason: "멘토 일정이 바뀌어 이번 행사에서는 멘토링이 어렵습니다.", until: "2026-12-24", ticket: 3 }
    )
  );

  await add("event-mentor-matched", "guide", "행사 멘토 매칭 안내 (관리자가 바꿔 줌)", () =>
    mailEventMentorMatched(
      { mentor, kind: "mentoring", name: "홍길동", organization: "예시 스타트업", email: "mentee@example.com", phone: "", message: "", details: { eventName: "비대면 멘토링 데이 · 12월" } },
      { from: "김예시", reason: "기존 멘토의 일정이 바뀌어 다른 멘토와 연결해 드립니다.", ticket: 3, profileUrl: `${url}/mentoring/mentors/${mentor}` }
    )
  );

  // 네트워크형
  await add("pmf", "network", "PMF 인터뷰 요청", () =>
    mailPmfRequest({ to: "", toName: "홍길동", from: { name: "김예시", company: "샘플랩", title: "대표", kind: "mentee", item: "소상공인 예약 관리 앱", target: "1인 미용실 원장" }, message: "미용실 예약 문제를 직접 겪어 보셨는지 20분만 여쭙고 싶습니다.", url })
  );

  // 기업 화면
  const login = companyLinkMail({ name: "홍길동", url: `${url}/company` });
  html("company-login", "account", "기업 화면 로그인 링크", login.subject, login.html);

  // 내부 알림형
  await add("new-request", "internal", "새 멘토링 신청 (멘토에게)", () => mailNewRequest({ ...b, status: "requested" }, url));
  await add("new-inquiry-matched", "internal", "관리자가 매칭한 요청 (새 멘토에게)", () =>
    mailNewInquiry({ mentor, kind: "mentoring", name: "홍길동", organization: "예시 스타트업", email: "mentee@example.com", phone: "010-0000-0000", message: "MVP 범위를 어떻게 줄일지 상담받고 싶습니다.", details: { eventName: "비대면 멘토링 데이 · 12월", ticket: 3 } }, url, { from: "김예시", reason: "기존 멘토의 일정이 바뀌어 다른 멘토와 연결해 드립니다." })
  );
  await add("new-inquiry", "internal", "새 문의 (멘토에게)", () =>
    mailNewInquiry({ mentor, kind: "mentoring", name: "홍길동", organization: "예시 스타트업", email: "mentee@example.com", phone: "010-0000-0000", message: "MVP 범위를 어떻게 줄일지 상담받고 싶습니다.", details: { stage: "아이디어", topics: ["PMF", "MVP"] } }, url)
  );
  return out;
}
