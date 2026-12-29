import type { GrantUsage } from "@/lib/support/grant-budget";
import type { FeedProgram } from "@/lib/support/feed";
import { randomBytes } from "node:crypto";
import type { Booking, BookingStatus, GroupSignup, MeetingDefaults, MeetingMode, Project, Proposal } from "../config";
import type { AvailabilityChange } from "../availability";
import type { MentoringInquiry, ProjectAssignment, ProjectMailRecord, RequesterProject, TeamProject } from "../inquiries";
import type { ProjectQuote } from "../quote";
import type { StoredContact } from "../contacts";
import type { Offer } from "../offer";
import type { Deal } from "../deals";
import type { PersonalEvent } from "../personal";
import type { PmfMember, PmfRequest } from "../pmf";
import type { NetworkLink } from "../network";
import type { MailSettings, QueuedMail, QueuedMailRow, QueueStatus } from "../mailQueue";
import type { ProfileData } from "../profileData";
import type { CompanyProfile } from "../company";
import type { SiteVisit } from "../../site/visits";
import type { SiteOverride, SiteOverrideKind, SiteOverrideData } from "../../site/overrides";
import type { ShowPost, ShowResponse } from "../../pmf/showroom";
import type { FormAnswers, SurveyResponse } from "../../site/survey-form";
import type { StoredMentorPassword } from "../mentor-passwords";

/** 저장된 멘토 프로필: data 가 null 이면 코드 기본값, photo_at 이 있으면 올린 사진이 있다 */
export type StoredProfile = { mentor: string; data: ProfileData | null; photo_at: string | null; updated_at: string };

/** 스마트폰 알림을 받을 기기 (브라우저가 준 구독 정보) */
export type PushSubscriptionRow = { mentor: string; endpoint: string; p256dh: string; auth: string; device: string; created_at: string };

/** 저장소 공통: 저장소 모양(Store), 오류, 공용 도우미 */

export class SlotTakenError extends Error {}
export class SlotChangedError extends Error {}

/** 표를 아직 만들지 않았을 때(그 기능의 SQL을 실행하기 전)의 오류인지 */
export function missingTable(e: unknown) {
  return e instanceof Error && /PGRST205|42P01|Could not find the table|does not exist/.test(e.message);
}
/**
 * `.catch(ifMissing([]))`: 표가 아직 없을 때만 fallback으로 넘어간다.
 * 연결 끊김 같은 다른 오류는 그대로 던진다. 빈 목록으로 숨기면 "고객 0명"처럼 보이고,
 * 그 빈 목록을 바탕으로 저장하면 기존 기록을 덮어쓸 수 있다.
 */
export function ifMissing<T>(fallback: T) {
  return (e: unknown): T => {
    if (missingTable(e)) return fallback;
    throw e;
  };
}
/** 그룹 신청을 받을 수 없을 때: full 정원 마감, dup 이미 그 그룹에 있음, limit 1인당 그룹 수 초과, missing 그룹 없음 */
export type GroupSignupProblem = "full" | "dup" | "limit" | "missing";
export class GroupSignupError extends Error {
  constructor(public problem: GroupSignupProblem) {
    super(`group signup ${problem}`);
  }
}
export const groupProblem = (text: string): GroupSignupProblem | null => {
  const m = text.match(/mentoring_group_(full|dup|limit|missing)/);
  return m ? (m[1] as GroupSignupProblem) : text.includes("mentor_group_signups_once") ? "dup" : null;
};

/** capacity: 동시 신청 인원 (없거나 1이면 1:1) */
/** split: 1:1 나누기 칸 수 (2~4, 없거나 1이면 나누지 않음). 나누면 capacity는 1 */
/** place: 멘토가 이 시간에 정한 대면 장소 (없으면 회차·참가자 선택을 따른다) */
export type Avail = { mentor: string; date: string; hour: number; project?: string | null; capacity?: number | null; split?: number | null; place?: string | null } & Partial<Record<MeetingMode, boolean>>;

export type MemberActivity = {
  bookings: Pick<Booking,"email"|"mentor"|"date"|"hour"|"minute"|"minutes"|"status"|"meeting_mode"|"session_done"|"project"|"session_no">[];
  groups: Pick<GroupSignup,"project"|"mentor"|"group_id"|"email"|"status">[];
  requests: (Pick<MentoringInquiry,"email"|"mentor"|"status"|"details"|"note"> & { id?: string })[];
};

/** 정부지원사업 자동 갱신: 매일 받아 온 공고 묶음과 마지막 수집 결과 */
import type { SearchCount } from "@/lib/support/searches";
export type SupportFeed = { usage?: GrantUsage; items: FeedProgram[]; report: Record<string, { ok: boolean; count: number; error?: string; pending?: number; rejected?: number }>; updated_at: string };

export type Store = {
  /** PMF 쇼룸: 아이디어 상세페이지와 경험 응답 */
  listShowPosts(): Promise<ShowPost[]>;
  getShowPost(id: string): Promise<ShowPost | null>;
  saveShowPost(post: ShowPost): Promise<void>;
  listShowResponses(post?: string, owner?: string): Promise<ShowResponse[]>;
  saveShowResponse(response: ShowResponse): Promise<void>;
  getSupportFeed(): Promise<SupportFeed | null>;
  saveSupportFeed(feed: Omit<SupportFeed, "updated_at">, expected?: string | null): Promise<boolean | void>;
  /** 지원사업 검색어와 결과 수만 날짜별로 센다. 누가 찾았는지는 받지 않는다 (표가 아직 없으면 오류 → ifMissing) */
  recordSearch(words: string, found: number): Promise<void>;
  /** since(YYYY-MM-DD, 한국 날짜) 부터의 검색어 */
  listSearches(since: string): Promise<SearchCount[]>;
  /** 콘텐츠를 열었다. 오늘 이미 센 표시(mark)면 더하지 않고, 지금까지의 조회수를 돌려준다 (표가 아직 없으면 오류) */
  recordView(item: string, mark: string): Promise<number>;
  /** 한 번이라도 열린 콘텐츠의 조회수 */
  listViews(): Promise<Record<string, number>>;
  listPlazaKeys(owner: string): Promise<string[]>;
  memberActivity(email: string): Promise<MemberActivity>;
  allowMentorLoginAttempt(mentor: string, valid: boolean): Promise<boolean>;
  getSchedulePasswordHash(mentor: string): Promise<string | null>;
  getMeetingDefaults(mentor: string): Promise<MeetingDefaults>;
  setMeetingDefaults(mentor: string, defaults: MeetingDefaults): Promise<void>;
  setSchedulePasswordHash(mentor: string, passwordHash: string): Promise<void>;
  listAvailability(mentor?: string): Promise<Avail[]>;
  saveAvailability(mentor: string, changes: readonly AvailabilityChange[]): Promise<void>;
  /** open일 때 project로 연다 (null이면 기본 멘토링 일정) */
  setAvailability(mentor: string, date: string, hours: readonly number[], open: boolean, project?: string | null, modes?: Partial<Record<MeetingMode, boolean>>): Promise<void>;
  listProjects(mentor?: string): Promise<Project[]>;
  getProject(id: string): Promise<Project | null>;
  createProject(input: Omit<Project, "id" | "status" | "created_at" | "completed_at">): Promise<Project>;
  updateProject(
    id: string,
    patch: Partial<Pick<Project, "name" | "sessions" | "status" | "password_hash" | "completed_at" | "roster" | "plan" | "instant" | "intro" | "mail" | "managers" | "mail_password" | "one_on_one" | "group_mode" | "groups" | "group_pick" | "crew" | "join_mode">>,
    mentor?: string
  ): Promise<Project | null>;
  setAvailabilityMode(mentor: string, date: string, hour: number, mode: MeetingMode, enabled: boolean): Promise<boolean>;
  listBookings(mentor?: string): Promise<Booking[]>;
  getBookingByToken(token: string): Promise<Booking | null>;
  listProposals(mentor?: string): Promise<Proposal[]>;
  listRequesterProjects(owner:string, verifiedEmail:string|null): Promise<RequesterProject[]>;
  listProjectInquiries(): Promise<MentoringInquiry[]>;
  listAssignedProjects(slug:string): Promise<TeamProject[]>;
  getProjectForMail(id:string):Promise<ProjectMailRecord|null>;
  projectMailStates(keys:string[]):Promise<{dedupe:string;status:QueueStatus}[]>;
  assignProjectInquiry(id:string, assignment:ProjectAssignment): Promise<boolean>;
  /** 견적의 바로 앞 버전을 본 저장만 반영한다 */
  saveProjectQuote(id:string, quote:ProjectQuote): Promise<boolean>;
  listMentoringInquiries(mentor: string): Promise<MentoringInquiry[]>;
  createMentoringInquiry(input: Omit<MentoringInquiry, "status" | "created_at" | "note">): Promise<boolean>;
  updateMentoringInquiry(mentor: string, id: string, patch: Partial<Pick<MentoringInquiry, "status" | "note">>): Promise<void>;
  /** 행사 멘토 요청 (문의함에 details.event로 들어간 것), 들어온 차례대로 */
  listEventRequests(event: string): Promise<MentoringInquiry[]>;
  commitEventRequests(event: string, before: MentoringInquiry[], after: MentoringInquiry[]): Promise<boolean>;
  listContacts(mentor: string): Promise<StoredContact[]>;
  /** 같은 멘토·이메일이면 준 값만 고친다 (logs를 빼면 기록은 그대로) */
  saveContact(input: Pick<StoredContact, "id" | "mentor" | "kind" | "email"> & Partial<Omit<StoredContact, "id" | "mentor" | "kind" | "email" | "created_at" | "updated_at">>): Promise<void>;
  deleteContact(mentor: string, id: string): Promise<void>;
  /** 저장된 고객(id)의 이메일을 바꾸고 예전 주소 목록을 함께 저장한다 */
  changeContactEmail(mentor: string, id: string, email: string, oldEmails: string[]): Promise<void>;
  listOffers(mentor: string): Promise<Offer[]>;
  getOfferByToken(token: string): Promise<Offer | null>;
  /** id가 같으면 고친다. 새로 만들 때만 token을 붙인다 */
  saveOffer(input: Pick<Offer, "id" | "mentor" | "title" | "data" | "profiles">): Promise<Offer>;
  deleteOffer(mentor: string, id: string): Promise<void>;
  /** 기관 영업 카드 (표가 아직 없으면 빈 목록) */
  listDeals(mentor: string): Promise<Deal[]>;
  /** id가 같으면 준 값만 고친다 */
  saveDeal(input: Pick<Deal, "id" | "mentor"> & Partial<Omit<Deal, "id" | "mentor" | "created_at" | "updated_at">>): Promise<void>;
  deleteDeal(mentor: string, id: string): Promise<void>;
  /** 개인 일정 (멘토만 본다. 표가 아직 없으면 오류 → ifMissing) */
  listPersonalEvents(mentor: string): Promise<PersonalEvent[]>;
  /** id가 같으면 고친다 */
  savePersonalEvent(input: Omit<PersonalEvent, "created_at" | "updated_at">): Promise<void>;
  deletePersonalEvent(mentor: string, id: string): Promise<void>;
  /** PMF 네트워크 참여자 (멘토와 상관없이 하나의 목록) */
  listPmfMembers(): Promise<PmfMember[]>;
  /** 같은 이메일이면 준 값만 고친다 */
  savePmfMember(input: Pick<PmfMember, "id" | "email" | "kind" | "name"> & Partial<Omit<PmfMember, "id" | "email" | "created_at" | "updated_at">>): Promise<void>;
  deletePmfMember(email: string): Promise<void>;
  /** 이 사람이 보내거나 받은 요청 */
  listPmfRequests(email: string): Promise<PmfRequest[]>;
  createPmfRequest(input: Pick<PmfRequest, "id" | "from_email" | "to_email" | "message">): Promise<void>;
  updatePmfRequest(id: string, patch: Partial<Pick<PmfRequest, "status" | "reply" | "decided_at">>): Promise<void>;
  /** 로그인 링크를 보내도 되는지 (gap초 안에 보낸 적이 있으면 false). true면 지금 보낸 것으로 적는다 */
  allowPmfLink(email: string, gapSeconds: number): Promise<boolean>;
  /** 연결 기록: 멘토를 가리지 않고 모두 읽는다 (사이트 관리 · 연결 기록 계산용) */
  listAllInquiries(): Promise<MentoringInquiry[]>;
  listAllContacts(): Promise<StoredContact[]>;
  listAllGroupSignups(): Promise<GroupSignup[]>;
  listAllPmfRequests(): Promise<PmfRequest[]>;
  /** 직접 적은 소개 기록 */
  listNetworkLinks(): Promise<NetworkLink[]>;
  saveNetworkLink(link: Omit<NetworkLink, "created_at">): Promise<void>;
  deleteNetworkLink(id: string): Promise<void>;
  /** 예약 메일: 이 멘토의 최근 30일과 앞으로 보낼 메일 (본문 없이) */
  listMailQueue(mentor: string): Promise<QueuedMailRow[]>;
  getQueuedMail(id: string, mentor?: string): Promise<QueuedMail | null>;
  /** 넣었으면 true. dedupe가 같은 메일이 이미 있으면 false */
  enqueueMail(input: Omit<QueuedMail, "status" | "error" | "tries" | "created_at" | "sent_at">): Promise<boolean>;
  /** 모든 멘토의 때가 된 메일 */
  dueMail(now: string, limit: number): Promise<QueuedMail[]>;
  /** from을 주면 그 상태일 때만 바꾼다. 바뀐 행 (없으면 null) */
  updateQueuedMail(id: string, patch: Partial<Pick<QueuedMail, "status" | "error" | "tries" | "send_at" | "sent_at" | "subject">>, opts?: { mentor?: string; from?: QueueStatus }): Promise<QueuedMail | null>;
  getMailSettings(mentor: string): Promise<MailSettings>;
  saveMailSettings(mentor: string, settings: MailSettings): Promise<void>;
  /** 프로필 편집 값 (저장한 멘토만) */
  listProfiles(): Promise<StoredProfile[]>;
  /** null 이면 코드 기본값으로 되돌린다 (사진은 그대로) */
  saveProfile(mentor: string, data: ProfileData | null): Promise<void>;
  /** 올린 사진 (data: 주소) */
  getProfilePhoto(mentor: string): Promise<string | null>;
  /** null 이면 기본 사진으로 되돌린다 */
  saveProfilePhoto(mentor: string, photo: string | null): Promise<void>;
  /** 스마트폰 알림을 켠 기기 (표가 아직 없으면 오류 → ifMissing) */
  listPushSubscriptions(mentor: string): Promise<PushSubscriptionRow[]>;
  /** 같은 멘토·기기면 새 값으로 바꾼다 */
  savePushSubscription(input: Omit<PushSubscriptionRow, "created_at">): Promise<void>;
  deletePushSubscription(mentor: string, endpoint: string): Promise<void>;
  /** 캘린더 구독 주소의 비밀 열쇠 (끄면 null) */
  getCalendarKey(mentor: string): Promise<string | null>;
  /** 열쇠를 새로 두거나 (null이면) 지운다. 바꾸면 예전 주소는 더 열리지 않는다 */
  setCalendarKey(mentor: string, key: string | null): Promise<void>;
  /** 기업 화면: 기업이 직접 적은 기업 정보 (이메일당 한 줄) */
  getCompany(email: string): Promise<CompanyProfile | null>;
  saveCompany(company: CompanyProfile): Promise<void>;
  /** 사이트 관리: 기업이 직접 적은 기업 정보 전체 (최근에 고친 것부터) */
  listCompanies(): Promise<CompanyProfile[]>;
  /** 사이트 관리 > 트래픽: 페이지 방문 한 줄 (표가 아직 없으면 오류 → ifMissing) */
  recordVisit(visit: Omit<SiteVisit, "created_at">): Promise<void>;
  /** since(ISO) 이후 방문, 최근 것부터 max줄까지 (표가 아직 없으면 오류 → ifMissing) */
  listVisits(since: string, max?: number): Promise<SiteVisit[]>;
  /** 사이트 관리: 멘토·행사 공개 설정 (표가 아직 없으면 오류 → ifMissing) */
  listSiteOverrides(): Promise<SiteOverride[]>;
  /** 사이트 관리: 행사 설문 요약 (key "survey:<행사>") */
  listSurveys(): Promise<SiteOverride[]>;
  /** 사이트 설문 답: 행사 · 브라우저마다 하나 (다시 보내면 고친다) (표가 아직 없으면 오류 → ifMissing) */
  saveSurveyResponse(event: string, visitor: string, answers: FormAnswers): Promise<void>;
  /** 사이트 설문 답 (누가 보냈는지는 돌려주지 않는다) */
  listSurveyResponses(): Promise<SurveyResponse[]>;
  /** 종이 설문 답 하나를 지운다 (사이트 응답은 지우지 않는다) */
  deletePaperSurveyResponse(event: string, id: string): Promise<void>;
  /** 사이트 관리에서 정한 멘토 로그인 비밀번호 (바꾼 값만, 원래 글자는 없다) (표가 아직 없으면 오류 → ifMissing) */
  listMentorPasswords(): Promise<StoredMentorPassword[]>;
  /** null이면 지운다 (Vercel 설정으로 돌아간다) */
  saveMentorPassword(mentor: string, hash: string | null): Promise<void>;
  /** null이면 지운다 (코드에 적힌 기본값으로) */
  saveSiteOverride(kind: SiteOverrideKind, key: string, data: SiteOverrideData | null): Promise<void>;
  /** 한 칸만 읽기 (행사 포스터처럼 공개 설정 목록에서 빼 둔 것) */
  getSiteOverride(kind: SiteOverrideKind, key: string): Promise<SiteOverrideData | null>;
  getProposalByToken(token: string): Promise<Proposal | null>;
  createProposal(input: Omit<Proposal, "id" | "token" | "status" | "mentor_note" | "booking_token" | "created_at" | "decided_at">): Promise<Proposal>;
  updateProposal(id: string, patch: Partial<Pick<Proposal, "status" | "mentor_note" | "booking_token" | "decided_at">>, mentor?: string): Promise<Proposal | null>;
  createBooking(
    input: Omit<Booking, "id" | "token" | "status" | "mentor_note" | "meeting_place" | "meeting_link" | "project" | "session_no" | "session_done" | "created_at" | "decided_at"> &
      Partial<Pick<Booking, "meeting_place" | "meeting_link" | "project" | "session_no">>
  ): Promise<Booking>;
  updateBooking(id: string, patch: Partial<Pick<Booking, "status" | "mentor_note" | "meeting_place" | "meeting_link" | "session_done" | "decided_at" | "final_notified_at" | "mail_log">>, mentor?: string): Promise<Booking | null>;
  /** 멘토의 그룹 신청 (취소 포함) */
  listGroupSignups(mentor: string): Promise<GroupSignup[]>;
  /** 정원·중복·1인당 그룹 수를 확인하고 바로 확정. 안 되면 GroupSignupError */
  createGroupSignup(input: Pick<GroupSignup, "mentor" | "project" | "group_id" | "name" | "email" | "phone" | "company" | "item">): Promise<GroupSignup>;
  /** 그룹 옮기기·취소·메일 기록. 옮기거나 되살릴 때도 정원을 확인한다 */
  updateGroupSignup(id: string, patch: Partial<Pick<GroupSignup, "status" | "group_id" | "mail_log" | "cancelled_at">>, mentor: string): Promise<GroupSignup | null>;
};

export const SEED_MENTOR = "park-yonggeun";
export const newToken = () => randomBytes(18).toString("base64url");
export const active = (s: BookingStatus) => s === "requested" || s === "confirmed";
// 장소·링크 열을 추가하기 전의 행도 같은 모양으로
export const withDetails = (b: Booking): Booking => ({
  ...b,
  meeting_place: b.meeting_place ?? "",
  meeting_link: b.meeting_link ?? "",
  project: b.project ?? null,
  session_no: b.session_no ?? null,
  session_done: b.session_done ?? false,
  final_notified_at: b.final_notified_at ?? null,
});
export const newProjectId = () => `p${randomBytes(4).toString("hex")}`;
