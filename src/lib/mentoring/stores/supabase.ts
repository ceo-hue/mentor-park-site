import type { Booking } from "../config";
import type { InquiryDetails } from "../inquiries";
import { DEFAULT_MAIL_SETTINGS, QUEUE_ROW_COLUMNS } from "../mailQueue";
import { SlotTakenError, SlotChangedError, GroupSignupError, groupProblem, type Store, type SupportFeed, newToken, withDetails, newProjectId } from "./shared";
import type { ShowPost, ShowResponse } from "../../pmf/showroom";
import { isPaperId, PAPER_BY, type FormAnswers } from "../../site/survey-form";

/** 운영 저장소: Supabase(PostgREST) */

export function supabaseStore(url: string, key: string): Store {
  const base = `${url.replace(/\/$/, "")}/rest/v1`;
  // 새 비밀 키(sb_secret_…)는 apikey 헤더로만 보낸다. 예전 service_role(JWT) 키는 Authorization에도 넣는다
  const headers: Record<string, string> = key.startsWith("sb_")
    ? { apikey: key, "Content-Type": "application/json" }
    : { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const req = async (pathAndQuery: string, init: RequestInit = {}) => {
    const res = await fetch(`${base}${pathAndQuery}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) }, cache: "no-store" });
    const text = await res.text();
    if (res.status === 409) {
      if (text.includes("mentor_group_signups")) throw new GroupSignupError("dup");
      throw new SlotTakenError("slot taken");
    }
    if (!res.ok) {
      if (text.includes("mentoring_slot_changed")) throw new SlotChangedError("slot changed");
      const problem = groupProblem(text);
      if (problem) throw new GroupSignupError(problem);
      throw new Error(`Supabase ${res.status}: ${text}`);
    }
    return text ? JSON.parse(text) : null;
  };
  const m = (mentor?: string) => (mentor ? `&mentor=eq.${encodeURIComponent(mentor)}` : "");
  /**
   * 배정과 견적은 details 한 칸에 함께 있다. 저장하려는 쪽은 바로 앞 버전일 때만 받고,
   * 다른 쪽도 읽은 뒤 바뀌지 않았을 때만 덮어써서 서로의 변경을 지우지 않는다.
   */
  const patchProject = async <K extends "assignment" | "quote">(id: string, key: K, value: NonNullable<InquiryDetails[K]>) => {
    const at = (k: "assignment" | "quote", version?: number) => `&details->${k}->>version=${version ? "eq." + version : "is.null"}`;
    const path = `/mentor_inquiries?id=eq.${encodeURIComponent(id)}&kind=eq.project&details->>event=is.null${at(key, value.version - 1)}`;
    const other = key === "quote" ? "assignment" : "quote";
    const [current] = await req(`${path}&select=details&limit=1`);
    if (!current) return false;
    const details: InquiryDetails = current.details ?? {};
    const rows = await req(`${path}${at(other, details[other]?.version)}&select=id`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ details: { ...details, [key]: value } }),
    });
    return rows.length === 1;
  };
  return {
    async allowMentorLoginAttempt(mentor, valid) {
      return (await req("/rpc/allow_mentor_login_attempt", {
        method: "POST",
        body: JSON.stringify({ p_mentor: mentor, p_valid: valid }),
      })) === true;
    },
    async getSchedulePasswordHash(mentor) {
      const rows = await req(`/mentor_schedule_passwords?select=password_hash${m(mentor)}&limit=1`);
      return rows?.[0]?.password_hash ?? null;
    },
    async getMeetingDefaults(mentor) {
      const rows = await req(`/mentor_meeting_defaults?select=place,link${m(mentor)}&limit=1`);
      return { place: rows?.[0]?.place ?? "", link: rows?.[0]?.link ?? "" };
    },
    async setMeetingDefaults(mentor, defaults) {
      await req("/mentor_meeting_defaults", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ mentor, ...defaults, updated_at: new Date().toISOString() }),
      });
    },
    async setSchedulePasswordHash(mentor, passwordHash) {
      await req("/mentor_schedule_passwords", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ mentor, password_hash: passwordHash }),
      });
    },
    async listAvailability(mentor) {
      const list = (cols: string) => req(`/availability?select=mentor,date,hour,in_person,remote,project${cols}${m(mentor)}&order=date.asc,hour.asc`);
      const missing = (e: unknown) => e instanceof Error && /42703|capacity|split|place/.test(e.message);
      for (const cols of [",capacity,split,place", ",capacity,split"]) {
        try {
          return await list(cols);
        } catch (e) {
          // mentor_slot_place.sql을 실행하기 전: 장소 열이 없으면 시간별 장소 없이 본다
          if (!missing(e)) throw e;
        }
      }
      // mentor_slot_split.sql을 실행하기 전: 나누기 열이 없으면 나누지 않은 칸으로 본다
      try {
        return await list(",capacity");
      } catch (e) {
        // mentor_slot_capacity.sql을 실행하기 전: 동시 신청 열이 없으면 모두 1:1 칸으로 본다
        if (missing(e)) return list("");
        throw e;
      }
    },
    async saveAvailability(mentor, changes) {
      await req("/rpc/save_mentoring_availability", { method: "POST", body: JSON.stringify({ p_mentor: mentor, p_changes: changes }) });
    },
    async setAvailability(mentor, date, hours, open, project = null, modes = {}) {
      if (!hours.length) return;
      if (open)
        await req(`/availability`, { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify(hours.map((hour) => ({ mentor, date, hour, project, in_person: Boolean(modes.in_person), remote: Boolean(modes.remote) }))) });
      else await req(`/availability?mentor=eq.${encodeURIComponent(mentor)}&date=eq.${date}&hour=in.(${hours.join(",")})`, { method: "DELETE" });
    },
    async setAvailabilityMode(mentor, date, hour, mode, enabled) {
      const rows = await req(`/availability?select=hour${m(mentor)}&date=eq.${encodeURIComponent(date)}&hour=eq.${hour}`, {
        method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ [mode]: enabled }),
      });
      return rows.length === 1;
    },
    listBookings: async (mentor) => ((await req(`/bookings?select=*${m(mentor)}&order=date.asc,hour.asc,created_at.desc`)) as Booking[]).map(withDetails),
    async getBookingByToken(token) {
      const rows = await req(`/bookings?select=*&token=eq.${encodeURIComponent(token)}&limit=1`);
      return rows?.[0] ? withDetails(rows[0]) : null;
    },
    listProjects: (mentor) => req(`/mentor_projects?select=*${m(mentor)}&order=created_at.asc`),
    async getProject(id) {
      return (await req(`/mentor_projects?select=*&id=eq.${encodeURIComponent(id)}&limit=1`))?.[0] ?? null;
    },
    async createProject(input) {
      const rows = await req(`/mentor_projects`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...input, id: newProjectId() }) });
      return rows[0];
    },
    async updateProject(id, patch, mentor) {
      const rows = await req(`/mentor_projects?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
      return rows?.[0] ?? null;
    },
    listProposals: (mentor) => req(`/mentor_proposals?select=*${m(mentor)}&order=created_at.desc`),
    async listRequesterProjects(owner,verifiedEmail) {
      const path="/mentor_inquiries?select=id,kind,email,message,created_at,status,details&kind=eq.project&details->>event=is.null";
      const [owned,guest]=await Promise.all([
        req(path+"&details->>requester=eq."+encodeURIComponent(owner)),
        verifiedEmail ? req(path+"&details->>requester=is.null&email=ilike."+
          encodeURIComponent(verifiedEmail.replace(/[\\%_]/g,ch=>"\\"+ch))) : [],
      ]);
      return [...owned,...guest];
    },
    async listProjectInquiries() {
      const cols="id,kind,mentor,created_at,name,organization,email,phone,message,status,details";
      return req("/mentor_inquiries?select="+cols+"&kind=eq.project&details->>event=is.null&order=created_at.desc,id.asc");
    },
    async listAssignedProjects(slug) {
      // 담당자 화면에서는 연락처, 문의 원문, 개인 메모를 조회하지 않는다.
      const member="&details->assignment->members=cs."+encodeURIComponent(JSON.stringify([slug]));
      return req("/mentor_inquiries?select=id,kind,status,details&kind=eq.project&details->>event=is.null"+member+"&order=created_at.desc,id.asc");
    },
    async getProjectForMail(id) {
      const [q]=await req("/mentor_inquiries?select=id,mentor,email,name,organization,details&kind=eq.project&details->>event=is.null&id=eq."+encodeURIComponent(id)+"&limit=1");
      return q??null;
    },
    async projectMailStates(keys) {
      const rows=[];
      for(let i=0;i<keys.length;i+=40){
        const batch=keys.slice(i,i+40).map(k=>encodeURIComponent(k)).join(",");
        rows.push(...await req("/mentor_mail_queue?select=dedupe,status&dedupe=in.("+batch+")"));
      }
      return rows;
    },
    assignProjectInquiry: (id,assignment) => patchProject(id,"assignment",assignment),
    saveProjectQuote: (id,quote) => patchProject(id,"quote",quote),
    listMentoringInquiries: (mentor) => req(`/mentor_inquiries?select=*${m(mentor)}&order=created_at.desc,id.asc`),
    async createMentoringInquiry(input) {
      // 같은 화면에서 두 번 눌러도 한 건만 (id가 같으면 무시). 새로 들어갔으면 true
      const rows = await req("/mentor_inquiries?on_conflict=id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify(input) });
      return Array.isArray(rows) && rows.length > 0;
    },
    listEventRequests: (event) => req(`/mentor_inquiries?select=*&details->>event=eq.${encodeURIComponent(event)}&order=created_at.asc,id.asc`),
    listContacts: (mentor) => req(`/mentor_contacts?select=*${m(mentor)}&order=updated_at.desc`),
    async saveContact(input) {
      await req("/mentor_contacts?on_conflict=mentor,email", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ ...input, updated_at: new Date().toISOString() }) });
    },
    async commitEventRequests(event, before, after) {
      const old = new Map(before.map(q => [q.id, JSON.stringify(q)]));
      const changed = after.filter(q => old.get(q.id) !== JSON.stringify(q));
      return (await req("/rpc/commit_event_requests", { method: "POST",
        body: JSON.stringify({ p_event: event, p_before: before, p_changes: changed }) })) === true;
    },
    async deleteContact(mentor, id) {
      await req(`/mentor_contacts?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "DELETE" });
    },
    async changeContactEmail(mentor, id, email, oldEmails) {
      await req(`/mentor_contacts?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "PATCH", body: JSON.stringify({ email, old_emails: oldEmails, updated_at: new Date().toISOString() }) });
    },
    listOffers: (mentor) => req(`/mentor_offers?select=*${m(mentor)}&order=updated_at.desc`),
    async getOfferByToken(token) {
      const rows = await req(`/mentor_offers?select=*&token=eq.${encodeURIComponent(token)}&limit=1`);
      return rows?.[0] ?? null;
    },
    async saveOffer(input) {
      const now = new Date().toISOString();
      const rows = await req(`/mentor_offers?id=eq.${encodeURIComponent(input.id)}${m(input.mentor)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ title: input.title, data: input.data, profiles: input.profiles, updated_at: now }) });
      if (rows?.[0]) return rows[0];
      const made = await req(`/mentor_offers`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...input, token: newToken() }) });
      return made[0];
    },
    async deleteOffer(mentor, id) {
      await req(`/mentor_offers?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "DELETE" });
    },
    async listDeals(mentor) {
      try {
        return await req(`/mentor_deals?select=*${m(mentor)}&order=updated_at.desc`);
      } catch (e) {
        // mentor_crm_sales.sql을 실행하기 전: 영업 카드가 없는 것으로 본다
        if (e instanceof Error && /mentor_deals|PGRST205|42P01/.test(e.message)) {
          console.warn("[mentoring] mentor_deals 표가 아직 없습니다. supabase/mentor_crm_sales.sql을 실행해 주세요.");
          return [];
        }
        throw e;
      }
    },
    async saveDeal(input) {
      // 있으면 준 값만 고치고(단계만 옮길 때 등), 없으면 새로 넣는다
      const { id, mentor, ...patch } = input;
      const rows = await req(`/mentor_deals?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }) });
      if (!rows?.[0]) await req(`/mentor_deals`, { method: "POST", body: JSON.stringify(input) });
    },
    async deleteDeal(mentor, id) {
      await req(`/mentor_deals?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "DELETE" });
    },
    listPushSubscriptions: (mentor) => req(`/mentor_push_subscriptions?select=*${m(mentor)}`),
    async savePushSubscription(input) {
      await req("/mentor_push_subscriptions", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify(input) });
    },
    async deletePushSubscription(mentor, endpoint) {
      await req(`/mentor_push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}${m(mentor)}`, { method: "DELETE" });
    },
    async getCalendarKey(mentor) {
      const rows = await req(`/mentor_calendar_feeds?select=key${m(mentor)}&limit=1`);
      return rows?.[0]?.key ?? null;
    },
    async setCalendarKey(mentor, key) {
      if (!key) {
        await req(`/mentor_calendar_feeds?${m(mentor).slice(1)}`, { method: "DELETE" });
        return;
      }
      await req("/mentor_calendar_feeds", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ mentor, key, created_at: new Date().toISOString() }) });
    },
    listPersonalEvents: (mentor) => req(`/mentor_personal_events?select=*${m(mentor)}&order=date.asc,start_time.asc`),
    async savePersonalEvent(input) {
      const { id, mentor, ...patch } = input;
      const rows = await req(`/mentor_personal_events?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }) });
      if (!rows?.[0]) await req(`/mentor_personal_events`, { method: "POST", body: JSON.stringify(input) });
    },
    async deletePersonalEvent(mentor, id) {
      await req(`/mentor_personal_events?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "DELETE" });
    },
    listPmfMembers: () => req(`/mentor_pmf_members?select=*&order=created_at.desc`),
    listAllInquiries: () => req(`/mentor_inquiries?select=*&order=created_at.desc,id.asc`),
    listAllContacts: () => req(`/mentor_contacts?select=*&order=updated_at.desc`),
    async listAllGroupSignups() {
      try {
        return await req(`/mentor_group_signups?select=*&order=created_at.asc`);
      } catch (e) {
        if (e instanceof Error && /mentor_group_signups|PGRST205|42P01/.test(e.message)) return [];
        throw e;
      }
    },
    listAllPmfRequests: () => req(`/mentor_pmf_requests?select=*&order=created_at.desc&limit=2000`),
    listNetworkLinks: () => req(`/mentor_network_links?select=*&order=created_at.desc`),
    async saveNetworkLink(link) {
      await req(`/mentor_network_links?on_conflict=id`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify(link) });
    },
    async deleteNetworkLink(id) {
      await req(`/mentor_network_links?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
    },
    async savePmfMember(input) {
      const { id, email, ...patch } = input;
      const rows = await req(`/mentor_pmf_members?email=eq.${encodeURIComponent(email)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }) });
      if (!rows?.[0]) await req(`/mentor_pmf_members`, { method: "POST", body: JSON.stringify({ id, email, ...patch }) });
    },
    async deletePmfMember(email) {
      await req(`/mentor_pmf_members?email=eq.${encodeURIComponent(email)}`, { method: "DELETE" });
    },
    listPmfRequests(email) {
      // 값에 점·@가 있으므로 큰따옴표로 감싼다
      const q = encodeURIComponent(`"${email}"`);
      return req(`/mentor_pmf_requests?select=*&or=(from_email.eq.${q},to_email.eq.${q})&order=created_at.desc&limit=500`);
    },
    async createPmfRequest(input) {
      await req(`/mentor_pmf_requests`, { method: "POST", body: JSON.stringify(input) });
    },
    async updatePmfRequest(id, patch) {
      await req(`/mentor_pmf_requests?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
    },
    async allowPmfLink(email, gapSeconds) {
      const since = new Date(Date.now() - gapSeconds * 1000).toISOString();
      const rows = await req(`/mentor_pmf_links?select=sent_at&email=eq.${encodeURIComponent(email)}&limit=1`);
      if (rows?.[0] && rows[0].sent_at > since) return false;
      await req(`/mentor_pmf_links?on_conflict=email`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ email, sent_at: new Date().toISOString() }) });
      return true;
    },
    listMailQueue(mentor) {
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
      return req(`/mentor_mail_queue?select=${QUEUE_ROW_COLUMNS}${m(mentor)}&send_at=gte.${encodeURIComponent(since)}&order=send_at.desc&limit=500`);
    },
    async getQueuedMail(id, mentor) {
      const rows = await req(`/mentor_mail_queue?select=*&id=eq.${encodeURIComponent(id)}${m(mentor)}&limit=1`);
      return rows?.[0] ?? null;
    },
    async enqueueMail(input) {
      if (!input.dedupe) {
        await req(`/mentor_mail_queue`, { method: "POST", body: JSON.stringify(input) });
        return true;
      }
      const rows = await req(`/mentor_mail_queue?on_conflict=dedupe`, { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify(input) });
      return Boolean(rows?.length);
    },
    dueMail(now, limit) {
      return req(`/mentor_mail_queue?select=*&status=eq.scheduled&send_at=lte.${encodeURIComponent(now)}&order=send_at.asc&limit=${limit}`);
    },
    async updateQueuedMail(id, patch, opts = {}) {
      const rows = await req(`/mentor_mail_queue?id=eq.${encodeURIComponent(id)}${m(opts.mentor)}${opts.from ? `&status=eq.${opts.from}` : ""}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
      return rows?.[0] ?? null;
    },
    listProfiles: () => req(`/mentor_profiles?select=mentor,data,photo_at,updated_at`),
    async saveProfile(mentor, data) {
      await req(`/mentor_profiles?on_conflict=mentor`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ mentor, data, updated_at: new Date().toISOString() }) });
    },
    async getProfilePhoto(mentor) {
      const rows = await req(`/mentor_profiles?select=photo${m(mentor)}&limit=1`);
      return rows?.[0]?.photo ?? null;
    },
    async saveProfilePhoto(mentor, photo) {
      const now = new Date().toISOString();
      await req(`/mentor_profiles?on_conflict=mentor`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ mentor, photo, photo_at: photo ? now : null, updated_at: now }) });
    },
    async getCompany(email) {
      const rows = await req(`/mentor_companies?select=*&email=eq.${encodeURIComponent(email)}&limit=1`);
      return rows?.[0] ?? null;
    },
    async saveCompany(company) {
      await req(`/mentor_companies?on_conflict=email`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ ...company, updated_at: new Date().toISOString() }) });
    },
    async listCompanies() {
      return (await req(`/mentor_companies?select=*&order=updated_at.desc&limit=2000`)) ?? [];
    },
    async recordVisit(visit) {
      await req(`/site_visits`, { method: "POST", body: JSON.stringify(visit) });
    },
    async recordSearch(words, found) {
      await req("/rpc/record_support_search", { method: "POST", body: JSON.stringify({ p_words: words, p_found: found }) });
    },
    async recordView(item, mark) {
      return Number(await req("/rpc/record_content_view", { method: "POST", body: JSON.stringify({ p_item: item, p_mark: mark }) })) || 0;
    },
    async listViews() {
      const out: Record<string, number> = {};
      for (let offset = 0; offset < 20000; offset += 1000) {
        const rows: { item: string; views: number }[] = (await req(`/content_views?select=item,views&order=item.asc&limit=1000&offset=${offset}`)) ?? [];
        for (const r of rows) out[r.item] = r.views;
        if (rows.length < 1000) break;
      }
      return out;
    },
    async listSearches(since) {
      const out = [];
      for (let offset = 0; offset < 10000; offset += 1000) {
        const rows = await req(`/support_searches?select=day,words,found,times&day=gte.${encodeURIComponent(since)}&order=day.desc,times.desc,words.asc&limit=1000&offset=${offset}`);
        out.push(...(rows ?? []));
        if (!rows || rows.length < 1000) break;
      }
      return out;
    },
    async listVisits(since, max = 20000) {
      // PostgREST는 한 번에 1000줄까지 주므로 나눠 읽는다.
      // 읽는 동안 새로 들어온 방문이 줄을 밀어 같은 줄을 두 번 세지 않게, 시작한 때까지로 범위를 고정한다
      const until = encodeURIComponent(new Date().toISOString());
      const out = [];
      for (let offset = 0; offset < max; offset += 1000) {
        const rows = await req(`/site_visits?select=visitor,who,path,referrer,device,country,created_at&created_at=gte.${encodeURIComponent(since)}&created_at=lt.${until}&order=created_at.desc,id.desc&limit=${Math.min(1000, max - offset)}&offset=${offset}`);
        out.push(...(rows ?? []));
        if (!rows || rows.length < 1000) break;
      }
      return out;
    },
    async listShowPosts() {
      const rows: { data: ShowPost }[] = await req(`/pmf_show_posts?select=data&order=created_at.desc&limit=1000`);
      return rows.map(r => r.data);
    },
    async getShowPost(id) {
      const rows: { data: ShowPost }[] = await req(`/pmf_show_posts?select=data&id=eq.${encodeURIComponent(id)}&limit=1`);
      return rows[0]?.data ?? null;
    },
    async saveShowPost(post) {
      await req(`/pmf_show_posts?on_conflict=id`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ id: post.id, owner: post.owner, status: post.status, data: post, created_at: post.created_at, updated_at: post.updated_at }) });
    },
    async listShowResponses(post, owner) {
      const filter = (post ? "&post=eq." + encodeURIComponent(post) : "") +
        (owner ? "&owner=eq." + encodeURIComponent(owner) : "");
      const rows: { data: ShowResponse }[] = await req(`/pmf_show_responses?select=data${filter}&limit=10000`);
      return rows.map(r => r.data);
    },
    async saveShowResponse(response) {
      await req(`/pmf_show_responses?on_conflict=post,owner`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ post: response.post, owner: response.owner, data: response, updated_at: new Date().toISOString() }) });
    },
    async getSupportFeed() {
      const rows: { data: Omit<SupportFeed, "updated_at">; updated_at: string }[] = await req(`/support_feed?id=eq.current&select=data,updated_at`);
      return rows[0] ? { ...rows[0].data, updated_at: rows[0].updated_at } : null;
    },
    async saveSupportFeed(feed, expected) {
      const body = JSON.stringify({ id: "current", data: feed, updated_at: new Date().toISOString() });
      if (expected !== undefined) {
        // 한 행을 처음 생성하거나, 읽었던 시각과 일치하는 경우에만 원문을 교체한다.
        const first = expected === null;
        const rows = await req(first ? "/support_feed?on_conflict=id&select=id"
          : "/support_feed?id=eq.current&updated_at=eq." + encodeURIComponent(expected) + "&select=id", {
          method: first ? "POST" : "PATCH", body,
          headers: { Prefer: (first ? "resolution=ignore-duplicates," : "") + "return=representation" },
        });
        return rows.length === 1;
      }
      await req("/support_feed?on_conflict=id", {
        method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body,
      });
    },
    async listPlazaKeys(owner) {
      const prefix = encodeURIComponent("plaza:" + owner + ":*");
      const keys: string[] = [];
      for (;;) {
        const rows: { key:string }[] = await req(`/site_overrides?select=key&kind=eq.company&key=like.${prefix}&order=key.asc&limit=500&offset=${keys.length}`);
        keys.push(...rows.map(row=>row.key));
        if (rows.length<500) return keys;
      }
    },
    async memberActivity(email) {
      // Filter at the database, then check exact normalized equality again before projection.
      const filter = "email=ilike." + encodeURIComponent(email.replace(/[\\%_]/g, ch => "\\" + ch));
      const [bookings,groups,requests] = await Promise.all([
        req(`/bookings?select=email,mentor,date,hour,minute,minutes,status,meeting_mode,session_done,project,session_no&${filter}&status=in.(requested,confirmed)`),
        req(`/mentor_group_signups?select=email,project,mentor,group_id,status&${filter}&status=eq.confirmed`),
        req(`/mentor_inquiries?select=id,email,mentor,status,details,note&${filter}&details->>event=not.is.null`),
      ]);
      return {bookings,groups,requests};
    },
    async listSiteOverrides() {
      // 설문 요약은 크고 공개 화면에는 필요 없으니 빼고 읽는다
      // 행사 포스터 그림도 크니 뺀다 (포스터 주소로 따로 읽는다)
      return (await req(`/site_overrides?select=kind,key,data,updated_at&key=not.like.${encodeURIComponent("plaza:*")}&key=not.like.${encodeURIComponent("survey:*")}&key=not.like.${encodeURIComponent("poster:*")}`)) ?? [];
    },
    async listSurveys() {
      return (await req(`/site_overrides?select=kind,key,data,updated_at&kind=eq.event&key=like.${encodeURIComponent("survey:*")}`)) ?? [];
    },
    async saveSurveyResponse(event, visitor, answers) {
      const now = new Date().toISOString();
      await req(`/event_survey_responses?on_conflict=event,visitor`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ event, visitor, answers, updated_at: now }) });
    },
    async listSurveyResponses() {
      const out = [];
      for (let offset = 0; offset < 10000; offset += 1000) {
        const rows: { event: string; visitor: string; answers: FormAnswers; updated_at: string }[] | null = await req(`/event_survey_responses?select=event,visitor,answers,updated_at&order=updated_at.desc,visitor.asc&limit=1000&offset=${offset}`);
        // 브라우저 번호는 돌려주지 않는다. 종이 설문만 번호(지우기용)와 적은 사람을 붙인다
        out.push(...(rows ?? []).map(({ event, visitor, answers, updated_at }) => (isPaperId(visitor) ? { event, answers, updated_at, paper: { id: visitor, by: String(answers?.[PAPER_BY] ?? "") } } : { event, answers, updated_at })));
        if (!rows || rows.length < 1000) break;
      }
      return out;
    },
    async deletePaperSurveyResponse(event, id) {
      if (!isPaperId(id)) throw new Error("not a paper response");
      await req(`/event_survey_responses?event=eq.${encodeURIComponent(event)}&visitor=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
    },
    async listMentorPasswords() {
      return (await req(`/mentor_passwords?select=mentor,hash,updated_at`)) ?? [];
    },
    async saveMentorPassword(mentor, hash) {
      if (hash === null) {
        await req(`/mentor_passwords?mentor=eq.${encodeURIComponent(mentor)}`, { method: "DELETE" });
        return;
      }
      await req(`/mentor_passwords?on_conflict=mentor`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ mentor, hash, updated_at: new Date().toISOString() }) });
    },
    async getSiteOverride(kind, key) {
      const rows = await req(`/site_overrides?select=data&kind=eq.${encodeURIComponent(kind)}&key=eq.${encodeURIComponent(key)}&limit=1`);
      return rows?.[0]?.data ?? null;
    },
    async saveSiteOverride(kind, key, data) {
      if (data === null) {
        await req(`/site_overrides?kind=eq.${encodeURIComponent(kind)}&key=eq.${encodeURIComponent(key)}`, { method: "DELETE" });
        return;
      }
      await req(`/site_overrides?on_conflict=kind,key`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ kind, key, data, updated_at: new Date().toISOString() }) });
    },
    async getMailSettings(mentor) {
      // select=* : 문자 열(sms)을 아직 만들지 않은 DB에서도 읽히게 (없으면 켜짐으로 본다)
      const rows = await req(`/mentor_mail_settings?select=*${m(mentor)}&limit=1`);
      const r = rows?.[0];
      return r ? { reminder: r.reminder, reminder_hour: r.reminder_hour, sms: r.sms ?? DEFAULT_MAIL_SETTINGS.sms } : { ...DEFAULT_MAIL_SETTINGS };
    },
    async saveMailSettings(mentor, settings) {
      await req(`/mentor_mail_settings?on_conflict=mentor`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ mentor, ...settings, updated_at: new Date().toISOString() }) });
    },
    async updateMentoringInquiry(mentor, id, patch) {
      const rows = await req(`/mentor_inquiries?id=eq.${encodeURIComponent(id)}${m(mentor)}&details->>cancelled=is.null&details->>released=is.null&select=id`,
        { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
      if (rows?.length !== 1) throw new Error("처리할 수 없는 문의입니다.");
    },
    async getProposalByToken(token) {
      const rows = await req(`/mentor_proposals?select=*&token=eq.${encodeURIComponent(token)}&limit=1`);
      return rows?.[0] ?? null;
    },
    async createProposal(input) {
      const rows = await req(`/mentor_proposals`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...input, token: newToken() }) });
      return rows[0];
    },
    async updateProposal(id, patch, mentor) {
      const rows = await req(`/mentor_proposals?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
      return rows?.[0] ?? null;
    },
    async createBooking(input) {
      const rows = await req(`/bookings`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...input, token: newToken() }) });
      return rows[0];
    },
    async updateBooking(id, patch, mentor) {
      const rows = await req(`/bookings?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
      return rows?.[0] ?? null;
    },
    async listGroupSignups(mentor) {
      try {
        return await req(`/mentor_group_signups?select=*${m(mentor)}&order=created_at.asc`);
      } catch (e) {
        // mentor_group_mentoring.sql을 실행하기 전: 그룹 신청이 없는 것으로 본다
        if (e instanceof Error && /mentor_group_signups|PGRST205|42P01/.test(e.message)) {
          console.warn("[mentoring] mentor_group_signups 표가 아직 없습니다. supabase/mentor_group_mentoring.sql을 실행해 주세요.");
          return [];
        }
        throw e;
      }
    },
    async createGroupSignup(input) {
      const rows = await req(`/mentor_group_signups`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...input, token: newToken() }) });
      return rows[0];
    },
    async updateGroupSignup(id, patch, mentor) {
      const rows = await req(`/mentor_group_signups?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
      return rows?.[0] ?? null;
    },
  };
}
