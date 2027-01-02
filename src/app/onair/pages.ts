import type { Metadata } from "next";
import { brand, share } from "@/content/site";
import type { Plaza } from "@/lib/site/onair";
import { branded, brief, company, listOf, trail, website } from "@/lib/site/ld";
import { siteUrl } from "@/lib/site-url";
import type { PublicPost } from "@/lib/talk/talk";
import { fieldsOf, withoutNotes } from "./benefits";
import { directory, hostOf, noticeCard, relatedMentors, tabs, type Tab } from "./directory";
import type { FirmRow } from "./firm-rows";
import { firmPath, firmTitle, menuName, noticePath, postPath, programPath, titled } from "./names";
import { getStatus } from "../support/catalog";
import { kindLabel } from "../support/investors/finder";
import { originInfo, originOf } from "./origin-list";

/**
 * 광장은 한 화면이지만 메뉴, 공고, 글마다 주소가 다르다.
 * 주소마다 이름과 설명, 대표 주소를 따로 알려 검색에 저마다 실리게 한다.
 */
export type Query = Record<string, string | string[] | undefined>;
export type PlazaPage = { metadata: Metadata; ld: object[] };
type Notice = Plaza["programs"][number];
type Sources = { data: Plaza; investorCount: number; post?: Pick<PublicPost, "id" | "title" | "body" | "by" | "at" | "same" | "count"> | null; /** 주소에 적힌 투자사 */ firm?: FirmRow; /** 주소에 적혔지만 지금 목록에 없는 공고 */ other?: Notice };

const full = (path: string) => new URL(path, siteUrl).href;
const one = (v: Query[string]) => typeof v === "string" ? v : v?.[0];
const named = (v?: string) => v && !/^[-–\s]+$/.test(v) ? v : "";
/** 자료에 없어 "공고문 확인"처럼 적어 둔 칸은 비운다 */
const said = (v?: string) => /확인(?:해 주세요\.?)?$/.test(v ?? "") ? "" : named(v);
/** 202701061700 → 2027-01-06T17:00:00+09:00 */
const time = (v?: string) => v && /^\d{12}$/.test(v)
  ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}T${v.slice(8, 10)}:${v.slice(10)}:00+09:00` : undefined;

function page(name: string | undefined, description: string, path: string, ld: object[] = [], more?: object): PlazaPage {
  const card = { title: name ?? share.title, description: name ? description : share.description };
  return {
    metadata: {
      title: titled(name), description, alternates: { canonical: path },
      openGraph: { ...card, url: path, siteName: brand.nameKo, locale: "ko_KR", type: "website" },
      twitter: { card: "summary_large_image", ...card },
    },
    ld: [...ld, ...path === "/" ? [] : branded(name ?? brand.nameKo, description, path, more)],
  };
}
const unlisted = (tab: Tab): PlazaPage => ({ metadata: { title: titled(tabs[tab]), robots: { index: false, follow: true } }, ld: [] });

/** 공고를 어디서 언제 받아 정리했는가. 날짜는 자료에 적힌 것만 */
function keptFrom(p: Notice) {
  const from = originInfo(originOf(p.source ?? "")), day = p.source?.match(/수집 (20\d\d-\d\d-\d\d)|(20\d\d-\d\d-\d\d) 수집/), on = day?.[1] ?? day?.[2];
  const said = [from?.name, on && on.split("-").map(Number).join(".") + " 확인"].filter(Boolean).join(", ");
  return { on, words: `${brand.nameKo} 정리${said && ` (${said})`}` };
}

export function noticeWords(p: Notice) {
  const benefit = (p.highlights ? [...p.highlights.terms, ...p.highlights.items].join(" · ") : "") || p.benefit?.split("| 개요:")[0] || p.form;
  const given = withoutNotes(benefit);
  return brief([
    // 받는 것이 적혀 있지 않은 공고는 이름으로 시작해야 서로 구분된다
    given ? "지원 내용: " + brief(given, 70) : brief(p.name, 90), said(p.target) && "대상: " + brief(p.target, 45), said(p.period) && "접수: " + p.period,
    p.msit && "게시: " + p.msit.posted.replaceAll("-", "."),
    "기관: " + [...new Set([[named(p.host), p.msit?.department].filter(Boolean).join(" "), named(p.agency)].filter(Boolean))].join(", "),
  ].filter(Boolean).join(". "), 200);
}

/** 목록의 한 줄: 지역, 받는 것, 접수 기간 */
const shortOf = (p: Notice) => [[p.region, p.district].filter(Boolean).join(" "), fieldsOf(p), said(p.period) && "접수 " + p.period].flat().filter(Boolean).join(" · ");

function noticePage(p: Notice, data: Plaza) {
  const place = [p.region, p.district].filter(Boolean).join(" "), path = noticePath(p.id), words = noticeWords(p);
  const host = named(p.host), runner = hostOf(p), source = p.url.startsWith("http") ? p.url : undefined;
  const kept = keptFrom(p), mentors = relatedMentors(data, noticeCard(p, data.minute));
  return page(p.name.includes(p.region) || !place ? p.name : `${p.name} · ${place}`, brief(words, 160) + ". " + kept.words, path, [
    {
      "@type": "GovernmentService", name: p.name, description: words, url: full(path), serviceType: fieldsOf(p),
      ...(place ? { areaServed: { "@type": "AdministrativeArea", name: p.region === "전국" ? "대한민국" : place } } : {}),
      ...(host ? { provider: { "@type": "Organization", name: host } } : {}),
      ...(runner ? { serviceOperator: { "@type": "Organization", name: runner } } : {}),
      ...(named(p.target) ? { audience: { "@type": "Audience", audienceType: brief(p.target, 200) } } : {}),
      ...(time(p.end) || source ? { offers: { "@type": "Offer", ...(time(p.start) ? { availabilityStarts: time(p.start) } : {}), ...(time(p.end) ? { availabilityEnds: time(p.end) } : {}), ...(source ? { url: source } : {}) } } : {}),
      ...(source ? { sameAs: source } : {}),
    },
    trail(full("/"), [["지원사업", full("/?tab=support")], [p.name, full(path)]]),
  ], {
    ...(source ? { isBasedOn: source } : {}), ...(kept.on ? { dateModified: kept.on } : {}),
    ...(mentors.length ? { mentions: mentors.map(m => ({ "@type": "Person", name: m.name, jobTitle: brand.nameKo + " 멘토", url: full("/mentoring/mentors/" + m.slug) })) } : {}),
  });
}

/** 투자사 한 곳: 공개 자료에서 확인한 것만 적는다 */
function firmPage({ f, items, services, stage, sectors }: FirmRow) {
  const path = firmPath(f.id), id = full(path) + "#firm", running = [...items.filter(i => i.status !== "마감"), ...services];
  const about = [
    [f.region, f.kinds.map(k => kindLabel[k]).join(", ")].filter(Boolean).join(" "), sectors.length && "투자 분야: " + brief(sectors.join(", "), 60),
    stage.source && "투자 단계: " + stage.label, f.vc?.live && `운용 펀드 ${f.vc.live}개`,
  ].filter(Boolean).join(". ");
  const words = [about, running.length && "운영: " + running.slice(0, 2).map(x => brief(x.title, 40)).join(", ") + (running.length > 2 ? ` 외 ${running.length - 2}건` : "")].filter(Boolean).join(". ");
  return page(firmTitle(f.name), `${f.name}. ${words}. ${brand.nameKo} 정리`, path, [
    { "@type": "Organization", "@id": id, name: f.name, description: about, ...(f.home ? { url: f.home } : {}), ...(f.region ? { address: { "@type": "PostalAddress", addressRegion: f.region, addressCountry: "KR" } } : {}) },
    trail(full("/"), [["투자사", full("/?tab=support&group=investors")], [f.name, full(path)]]),
    ...(running.length ? [listOf(f.name + "의 프로그램과 서비스", running.map(x => ({ name: x.title, url: full(x.url), note: brief("summary" in x ? x.summary : x.text) || undefined })))] : []),
  ], { about: { "@id": id } });
}

export function plazaPage(query: Query, { data, investorCount, post, firm, other }: Sources): PlazaPage {
  const asked = one(query.tab) ?? "home", tab: Tab = Object.hasOwn(tabs, asked) ? asked as Tab : "home";
  const lists = directory(data, data.minute);
  switch (tab) {
    case "home": return page(undefined, `${brand.creed}. ${brand.nameKo}은 ${brand.about}입니다. 지금 신청할 수 있는 정부지원사업 ${lists.support.length}건과 투자사 ${investorCount}곳을 봅니다.`, "/", [
      company, website,
    ]);
    case "support": {
      if (one(query.group) === "investors" && firm) return firmPage(firm);
      if (one(query.group) === "investors") return page(menuName(tab, "investors"),
        `${brand.nameKo}이 정리한 TIPS 운영사, 액셀러레이터, 벤처캐피탈 ${investorCount}곳의 투자 분야와 단계, 운영하는 프로그램과 서비스를 지도와 목록으로 봅니다.`, "/?tab=support&group=investors");
      if (one(query.group) === "spaces") return page(menuName(tab, "spaces"),
        brand.nameKo + "이 정리한 전국 창업보육센터, 1인 창조기업 지원센터, 창조경제혁신센터의 위치와 호실 면적, 임대료, 보증금을 지도와 목록으로 봅니다.", "/?tab=support&group=spaces");
      const id = one(query.notice), notice = id && lists.support.find(i => i.id === "support:" + id)?.notice;
      if (notice) return noticePage(notice, data);
      if (id && other && String(other.id) === id) {
        // 신청할 수 없는 공고는 상태를 먼저 말하고, 끝난 것은 검색에 싣지 않는다
        const shown = noticePage(other, data), status = getStatus(other, data.minute), description = `${status}. ${shown.metadata.description}`;
        return { ...shown, metadata: { ...shown.metadata, description, openGraph: { ...shown.metadata.openGraph, description }, twitter: { ...shown.metadata.twitter, description },
          ...(status === "마감" ? { robots: { index: false, follow: true } } : {}) } };
      }
      return page(menuName(tab), `${brand.nameKo}이 정리한, 지금 신청할 수 있는 정부지원사업과 창업지원금 공고 ${lists.support.length}건을 지역, 지원혜택, 지원대상으로 찾고 지도에서 위치를 봅니다.`, "/?tab=support",
        [listOf("신청할 수 있는 정부지원사업", lists.support.map(i => ({ name: i.title, url: full(noticePath(i.notice!.id)), note: shortOf(i.notice!) })))]);
    }
    case "event": {
      const all = [...lists.events, ...lists.past], key = one(query.program), item = key ? all.find(i => i.event!.key === key) : undefined;
      if (item) return page(item.title, brief([item.date, item.place, item.body].filter(Boolean).join(" · ")), programPath(item.event!));
      return page(menuName(tab), brand.nameKo + "에서 보는 창업 교육, 행사, 멘토링 프로그램의 일정과 장소, 참여 멘토, 지난 프로그램의 기록을 봅니다.", "/?tab=event",
        [listOf("창업 프로그램", all.map(i => ({ name: i.title, url: full(programPath(i.event!)) })))]);
    }
    case "talk": {
      if (one(query.post) && !post) return unlisted(tab);
      if (post) {
        const words = brief(post.body || post.title);
        return page(post.title, words, postPath(post.id), [{
          "@type": "DiscussionForumPosting", headline: post.title, text: brief(post.body || post.title, 5000), url: full(postPath(post.id)), datePublished: new Date(post.at).toISOString(),
          author: { "@type": "Person", name: post.by || "익명" }, commentCount: post.count,
          interactionStatistic: { "@type": "InteractionCounter", interactionType: "https://schema.org/LikeAction", userInteractionCount: post.same },
        }]);
      }
      return page(menuName(tab), "창업 고민과 경험담, 지원사업 이야기, 만든 것을 창업자끼리 나누는 " + brand.nameKo + " 커뮤니티입니다.", "/?tab=talk");
    }
    case "mentor": return page(menuName(tab), `사업계획서, 투자·IR, 기술·제품, 마케팅·브랜딩 등 분야별 ${brand.nameKo} 멘토 ${data.mentors.length}명의 경력과 전문 분야를 보고 상담을 신청합니다.`, "/?tab=mentor",
      [listOf("분야별 창업 멘토", data.mentors.map(m => ({ name: m.name, url: full("/mentoring/mentors/" + m.slug) })))]);
    // 검색 결과와 MY는 검색에 싣지 않는다
    default: return unlisted(tab);
  }
}
