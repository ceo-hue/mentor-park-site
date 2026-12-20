import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { mentors, defaultMentor } from "@/content/mentors";
import { managementAccess } from "@/lib/mentoring/auth";
import { eventName, eventPath, todayKST } from "@/content/events";
import { mentorActivities } from "@/content/site";
import { mentorsReady } from "@/lib/mentoring/store";
import { siteSettings } from "@/lib/site/settings";
import { eventHidden, mentorHidden, openCrew } from "@/lib/site/overrides";
import { allEvents } from "@/lib/site/custom-events";
import { PROJECT_STAGES, PROJECT_TOPICS } from "@/lib/mentoring/inquiries";
import { universeHref } from "@/app/support/journey";
import { worlds } from "@/app/support/worlds";
import type { EventStar, MentorNode } from "../data";
import Synapse from "../Synapse";
import Galaxy from "../Galaxy";
import Resonance from "../Resonance";
import Core from "../Core";
import { publicPosts } from "@/lib/pmf/showroom-server";

export const dynamic = "force-dynamic";

const spaces = ["mentor", "pmf", "event", "project"] as const;
type Space = (typeof spaces)[number];
const isSpace = (id: string): id is Space => (spaces as readonly string[]).includes(id);

const blurbs: Record<Space, string> = {
  mentor: "지금 막힌 고민을 고르면 잘 맞는 멘토가 빛나는 3D 멘토 연결망입니다.",
  pmf: "질문에 답하며 고객과 제품이 얼마나 맞물리는지 3D로 확인하는 PMF 자가 진단입니다.",
  event: "온에어플래닛의 창업 행사와 강의를 별로 펼친 3D 은하입니다.",
  project: "필요한 일을 골라 프로젝트를 3D로 설계하고 바로 문의하세요.",
};

export async function generateMetadata({ params }: { params: Promise<{ world: string }> }): Promise<Metadata> {
  const { world } = await params;
  if (!isSpace(world)) return { title: "온에어플래닛 UNIVERSE" };
  const title = `${worlds[world].name} 3D · ${worlds[world].label} | 온에어플래닛`;
  return {
    title,
    description: blurbs[world],
    alternates: { canonical: `/universe/${world}` },
    openGraph: { title, description: blurbs[world], url: `/universe/${world}` },
  };
}

export default async function WorldPage({ params }: { params: Promise<{ world: string }> }) {
  const { world } = await params;
  if (world === "support") redirect(universeHref);
  if (!isSpace(world)) notFound();

  if (world === "pmf") {
    // 광장에서 하트한 아이디어의 이름을 보여 주려고 공개된 것만 (제목만) 넘긴다
    const { posts } = await publicPosts().catch(() => ({ posts: [] }));
    return <Resonance mentor={defaultMentor.slug} ideas={posts.map(p => ({ id: p.id, title: p.title }))} />;
  }
  if (world === "project") return <Core stages={[...PROJECT_STAGES]} topics={[...PROJECT_TOPICS]} />;

  const [, settings] = await Promise.all([mentorsReady(), siteSettings()]);
  const shown = allEvents(settings).filter((e) => !eventHidden(e.slug, settings));

  if (world === "mentor") {
    const access = await managementAccess();
    const nodes: MentorNode[] = mentors
      .filter((m) => !mentorHidden(m.slug, settings))
      .map((m) => ({
        slug: m.slug,
        name: m.name,
        title: m.title,
        photo: m.photo,
        summary: m.summary,
        tags: m.tags,
        events: shown
          .filter((e) => e.speakers.includes(m.slug) || openCrew(e, settings).includes(m.slug))
          .map((e) => ({ slug: e.slug, name: eventName(e) })),
      }));
    // 멘토 로그인: 이미 들어와 있으면 그 멘토의 관리페이지로 바로 간다
    const manage = access ? { href: access.role === "mentor" ? `/mentoring/admin?mentor=${access.mentor.slug}` : "/mentoring/admin", name: access.role === "mentor" ? access.mentor.name : access.self?.name ?? "관리자" } : null;
    return <Synapse mentors={nodes} manage={manage} logins={mentors.map(({ slug, name }) => ({ slug, name }))} />;
  }

  const today = todayKST();
  const names = new Map(mentors.map((m) => [m.slug, m.name]));
  const site: EventStar[] = shown.map((e) => ({
    key: e.slug,
    name: eventName(e),
    line: e.tagline || e.subtitle,
    date: e.date,
    until: e.until,
    kind: "site",
    when: (e.until ?? e.date) >= today ? "upcoming" : "past",
    lecture: false,
    href: eventPath(e.slug),
    external: false,
    linkLabel: (e.until ?? e.date) >= today ? "행사 안내·신청 보기" : "행사 기록 보기",
    poster: e.poster,
    place: e.online ? "비대면 온라인" : e.venue?.name,
    mentors: [...new Set([...e.speakers, ...openCrew(e, settings)])].map((s) => names.get(s)).filter((n): n is string => !!n),
  }));
  const { pmf, workshop, ir, lecture } = mentorActivities;
  const records: EventStar[] = [pmf, workshop, ir, lecture].map((r, i) => ({
    key: "record-" + i,
    name: r.title,
    line: r.role,
    date: r.year ?? "",
    kind: "record",
    when: "past",
    lecture: r === lecture || r === workshop,
    href: r.url,
    external: true,
    linkLabel: ("linkLabel" in r && r.linkLabel) || "강의 소개 보기",
    mentors: [defaultMentor.name],
  }));
  return <Galaxy stars={[...site, ...records]} today={today} />;
}
