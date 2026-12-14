import "server-only";
import { createHash } from "node:crypto";
import { mentors } from "@/content/mentors";
import { eventName } from "@/content/events";
import { allEvents } from "@/lib/site/custom-events";
import { EMPTY_SETTINGS, settingsOf } from "@/lib/site/overrides";
import { mentorLoginEmail } from "./auth";
import { ifMissing, mentorsReady, type AnyStore } from "./store";
import { buildNetwork, type Network, type NetworkLink } from "./network";
import type { PmfMember, PmfRequest } from "./pmf";

/**
 * 연결 기록을 저장소에서 모아 계산한다. 표가 아직 없으면(SQL 실행 전) 그 기록만 빠진다.
 * 같은 서버에서 짧은 시간에 여러 번 부르면 한 번만 읽는다 (10초)
 */
let cached: { at: number; net: Network } | null = null;
let inFlight: Promise<Network> | null = null;

export async function loadNetwork(store: AnyStore, fresh = false): Promise<Network> {
  if (!fresh && cached && Date.now() - cached.at < 10_000) return cached.net;
  if (!fresh && inFlight) return inFlight;
  const job = (async () => {
    await mentorsReady();
    const [overrides, projects, inquiries, bookings, groupSignups, contacts, pmfMembers, pmfRequests, links] = await Promise.all([
      store.listSiteOverrides().catch(ifMissing(null)),
      store.listProjects(),
      store.listAllInquiries().catch(ifMissing([])),
      store.listBookings(),
      store.listAllGroupSignups().catch(ifMissing([])),
      store.listAllContacts().catch(ifMissing([])),
      store.listPmfMembers().catch(ifMissing([] as PmfMember[])),
      store.listAllPmfRequests().catch(ifMissing([] as PmfRequest[])),
      store.listNetworkLinks().catch(ifMissing([] as NetworkLink[])),
    ]);
    const settings = overrides ? settingsOf(overrides) : EMPTY_SETTINGS;
    const net = buildNetwork({
      mentors: mentors.map((m) => ({ slug: m.slug, name: m.name, title: m.title, emails: [mentorLoginEmail(m)].filter((x): x is string => Boolean(x)) })),
      events: allEvents(settings).map((e) => ({ slug: e.slug, name: eventName(e), date: e.date, mentors: e.mentors, speakers: e.speakers })),
      projects,
      inquiries,
      bookings,
      groupSignups,
      contacts,
      pmfMembers,
      pmfRequests,
      links,
    });
    cached = { at: Date.now(), net };
    return net;
  })();
  inFlight = job;
  try {
    return await job;
  } finally {
    if (inFlight === job) inFlight = null;
  }
}

/** 연결 기록을 바꾼 뒤 다음 읽기에서 새로 계산하게 한다 */
export const forgetNetwork = () => {
  cached = null;
};

/** 주소에 이메일을 넣지 않도록 사람마다 짧은 번호를 쓴다 */
export const personId = (key: string) => createHash("sha256").update(`onair-network:${key}`).digest("base64url").slice(0, 14);

export function keyOfPersonId(net: Network, id: string | undefined) {
  if (!id) return null;
  for (const key of net.nodes.keys()) if (personId(key) === id) return key;
  return null;
}
