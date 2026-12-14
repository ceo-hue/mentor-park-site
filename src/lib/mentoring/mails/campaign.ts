import type { MailAttachment } from "./send";
import { brandSubject, button, buttonPair, card, ghostButton, C, chip, chips, display, DISPLAY, DSIZE, esc, hint, infoCard, link, listCards, mentorOf, noteBox, qrBlock, rows, sectionLabel, smallButton, SPACE, TYPE, wrap, type Head } from "./layout";
import { lead as leadOf, paragraphs } from "./compose";

/** 고객 메일 (웹진 · 프로필 · 제안서 · 링크·QR · 서류 · 자료 요청) */


/** 제안서 메일에 붙는 문서 (요약 + 링크) */
export type CampaignOffer = { offer: import("../offer").Offer; url: string; profiles: { slug: string; name: string }[] };

/** 고객 메일 한 통을 만든다. 소식형 틀 (멘토 카드 없이 머리·꼬리 띠) */
export async function buildCampaign(
  input: import("../campaign").CampaignInput,
  to: { mentor: string; call: string },
  links: { unsubscribe?: string; site: string },
  qrPng?: Buffer,
  doc?: CampaignOffer,
  /** 서류 메일: 첨부할 서류 (이름·크기. 파일 내용은 보내는 쪽에서 첨부로 붙인다). url이 있으면 카드에 다운로드 버튼, until은 그 링크의 기한 */
  files?: { name: string; size: number; url?: string }[],
  until?: string
): Promise<{ subject: string; html: string; attachments: MailAttachment[] }> {
  const { CAMPAIGN_LABEL } = await import("../campaign");
  const m = mentorOf(to);
  const attachments: MailAttachment[] = [];
  const lead = leadOf(`${to.call}, 안녕하세요.`, input.message);
  let body = "";
  let title = "";
  let sub = "";
  let word: Head["word"] = "NEWS";

  if (input.kind === "webzine") {
    const w = input.webzine;
    title = w.title || "온에어플래닛 웹진";
    sub = `${m.name} 멘토가 전하는 극·초기 스타트업 소식`;
    const articles = w.articles
      .filter((a) => a.title.trim() || a.body.trim())
      .map((a, i) =>
        // 기사 카드: 왼쪽 큰 번호(머리 띠 글꼴), 오른쪽 제목·본문·READ MORE
        card(
          `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td width="56" style="vertical-align:top;padding:${SPACE.xs}px 0">${display(String(i + 1).padStart(2, "0"), DSIZE.number)}</td>
            <td style="vertical-align:top;padding:${SPACE.xs}px 0">
              ${a.title ? `<p style="margin:0;${TYPE.heading};color:${C.ink}">${esc(a.title)}</p>` : ""}
              ${a.body.trim() ? `<div style="margin-top:${a.title ? SPACE.xs : 0}px;${TYPE.small};color:${C.text}">${a.body
                .split(/\n{2,}/)
                .map((p) => p.trim())
                .filter(Boolean)
                .map((p, j) => `<p style="margin:${j ? SPACE.s : 0}px 0 0;white-space:pre-wrap">${esc(p)}</p>`)
                .join("")}</div>` : ""}
              ${a.link ? `<p style="margin:${SPACE.m}px 0 0"><a href="${esc(a.link)}" style="font-family:${DISPLAY};font-size:${DSIZE.tag}px;letter-spacing:.06em;color:${C.brand};text-decoration:none">READ MORE &rarr;</a></p>` : ""}
            </td>
          </tr></table>`,
          { gap: i ? SPACE.s : 0, tone: "white" }
        )
      )
      .join("");
    body = `${lead}${paragraphs(w.intro)}${sectionLabel("이번 호")}${articles}`;
  } else if (input.kind === "profile") {
    const { findMentor } = await import("@/content/mentors");
    const { specialties } = await import("@/content/site");
    // 소개할 멘토: 고른 멘토(추천), 없으면 보내는 멘토 자신
    const picked = (input.profile?.mentors ?? []).map((s) => findMentor(s)).filter((x): x is NonNullable<typeof x> => Boolean(x));
    const list = picked.length ? picked : [m];
    title = list.length === 1 ? `${list[0].name} 멘토를 소개합니다` : `멘토 ${list.length}명을 소개합니다`;
    // 다른 멘토만 소개하면 누가 추천하는지 머리 띠에 함께 적는다 (나도 함께 소개하면 필요 없다)
    const by = list.every((x) => x.slug !== m.slug) ? ` · ${m.name} 멘토 추천` : "";
    sub = (list.length === 1 ? list[0].title : list.map((x) => `${x.name} 멘토`).join(" · ")) + by;
    word = "PROFILE";
    const { profilePdfName, profilePdfOf } = await import("../profilePdf");
    const blocks: string[] = [];
    for (const [i, pm] of list.entries()) {
      const p = pm.profile;
    // 전문 분야: 사이트의 전문 분야 3가지를 쓰는 멘토는 그것을, 아니면 멘토의 분야 태그를
    const spec = p?.specialties
      ? listCards(specialties.map((s) => `<b>${esc(s.title)}</b><br/><span style="${TYPE.small};color:${C.muted}">${esc(s.outcome)}</span>`))
      : pm.tags.length
        ? chips(pm.tags.map((x) => chip(x)))
        : "";
    // 경력 대신 스타트업 멘토 이력만: 멘토 풀 등록 + 창업 관련 자격, 최근 기관 멘토링·강의
    const line = (head: string, tail: string) => `${esc(head)}${tail ? ` <span style="color:${C.muted}">· ${esc(tail)}</span>` : ""}`;
    // 날짜순: 지금도 활동 중(~ 현재)이 먼저, 그다음 끝난(받은) 때가 최근인 순. 끝난 때가 같으면 시작이 늦은 쪽이 먼저
    const periodKey = (period: string) => {
      const dates = [...period.matchAll(/(\d{4})(?:\.(\d{1,2}))?/g)].map((d) => Number(d[1]) * 100 + Number(d[2] ?? 0));
      const end = /현재/.test(period) ? 999999 : (dates.at(-1) ?? 0);
      return { end, start: dates[0] ?? 0 };
    };
    const poolRows: [string, string][] = [
      ...(p?.pools ?? []).map((x): [string, string] => [x.period, line(x.org, x.role)]),
      ...(p?.education ?? []).filter((x) => /창업|멘토|컨설팅|투자/.test(x.name)).map((x): [string, string] => [x.period, line(x.name, x.note)]),
    ].sort(([a], [b]) => {
      const x = periodKey(a);
      const y = periodKey(b);
      return y.end - x.end || y.start - x.start;
    });
    const recordKey = (date: string) => {
      const d = date.match(/(\d{4})(?:\.(\d{2}))?/);
      return d ? Number(d[1]) * 100 + Number(d[2] ?? 0) : 0;
    };
    const records = [...(p?.records?.mentoring ?? []), ...(p?.records?.lecture ?? [])].sort((a, b) => recordKey(b.date) - recordKey(a.date));
    const recentRows = records.slice(0, 5).map((x): [string, string] => [x.date || "온라인", line(x.org, x.program)]);
      blocks.push(`
      ${list.length > 1 ? `<div style="margin-top:${i ? SPACE.xl * 2 : SPACE.xl}px;border-top:${i ? `1px solid ${C.line}` : "0"};padding-top:${i ? SPACE.xl : 0}px"></div>` : ""}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:${SPACE.xl}px"><tr>
        <td width="128" style="vertical-align:top"><img src="${links.site}${pm.photo}" width="112" height="148" alt="${esc(pm.name)} 멘토" style="display:block;width:112px;height:148px;border-radius:12px;object-fit:cover;border:0" /></td>
        <td style="vertical-align:top;${TYPE.small};color:${C.text}"><span style="${TYPE.heading};color:${C.ink}">${esc(pm.name)}</span><br/>${esc(pm.title)}<br/>${esc(pm.summary)}</td>
      </tr></table>
      ${spec ? `${sectionLabel("전문 분야")}${spec}` : ""}
      ${poolRows.length ? `${sectionLabel("스타트업 멘토 풀 · 자격", "POOLS")}${card(rows(poolRows, 140), { tone: "white" })}` : ""}
      ${recentRows.length ? `${sectionLabel("최근 기관 멘토링 · 강의", "ACTIVITY")}${card(rows(recentRows, 140), { tone: "white" })}` : ""}
      ${buttonPair([`${links.site}/mentoring/mentors/${pm.slug}`, list.length > 1 ? `${pm.name} 멘토 프로필` : "프로필 전체 보기"], [`${links.site}/mentoring/mentors/${pm.slug}/pdf?download=1`, "프로필 PDF 받기"])}`);
      // 기관 기안용 프로필 PDF (지금 프로필 내용으로 만든다)
      attachments.push({ filename: profilePdfName(pm), content: await profilePdfOf(pm, links.site) });
    }
    body = `${lead}${blocks.join("")}
      ${hint(list.length > 1 ? "기안에 쓰실 수 있게 멘토마다 프로필 PDF를 첨부했습니다. 각 멘토의 버튼으로도 최신 프로필 PDF를 받으실 수 있습니다." : "기안에 쓰실 수 있게 프로필 PDF를 첨부했습니다. 위 버튼으로도 최신 프로필 PDF를 받으실 수 있습니다.")}`;
  } else if (input.kind === "proposal") {
    const { dayLabel } = await import("../offer");
    const d = doc?.offer.data;
    title = d ? [d.titleLine, `${d.titleEm}${d.titleTail}`].filter((x) => x.trim()).join(" ") || doc!.offer.title : "제안서";
    sub = d?.kicker ? `${d.kicker} · ${m.name} 멘토` : `${m.name} 멘토 · 온에어플래닛`;
    word = "PROPOSAL";
    const info = d ? d.info.filter((r) => r.label.trim() && r.value.trim()) : [];
    const plans = d ? d.plans.filter((p) => p.name.trim()) : [];
    const days = d ? d.available.map((n) => chip(dayLabel(d.year, d.month, n))).join(" ") : "";
    const tabs = ["제안 내용", ...(doc?.profiles ?? []).map((p) => `멘토 프로필 · ${p.name}`)];
    body = `${lead}${d?.lead ? paragraphs(d.lead) : ""}
      ${info.length ? `${sectionLabel("한눈에 보기")}${infoCard(info.map((r) => [r.label, esc(r.value)]))}` : ""}
      ${plans.length ? `${sectionLabel(d!.plansTitle || "진행 방식", "PLANS")}${listCards(plans.map((p, i) => `${chip(`${i + 1}안`, "ink")} <b>${esc(p.name)}</b>${p.groups ? `<span style="color:${C.muted}"> · ${esc(p.groups)}</span>` : ""}${p.perPerson ? `<br/><span style="${TYPE.small};color:${C.muted}">1인당 ${esc(p.perPerson)}${p.days ? ` · ${esc(p.days)}` : ""}</span>` : ""}`))}` : ""}
      ${days ? `${sectionLabel("멘토 가능일")}${card(`<p style="margin:0 0 ${SPACE.s}px;${TYPE.small};color:${C.muted}">${d!.year}년 ${d!.month}월${d!.timeLabel ? ` · ${esc(d!.timeLabel)}` : ""}</p>${chips([days])}`, { tone: "white" })}` : ""}
      ${sectionLabel("문서에 담긴 내용")}${card(chips(tabs.map((t) => chip(t))), { tone: "white" })}
      ${doc ? button(doc.url, "제안서 전체 보기") : ""}
      ${hint("문서 위쪽 탭으로 제안 내용과 멘토 프로필을 오가며 볼 수 있고, 'PDF로 저장'으로 내려받을 수 있습니다.")}
      ${d?.reply ? noteBox(d.reply, "회신 요청") : ""}
      ${ghostButton(`mailto:${m.email}?subject=${encodeURIComponent(`[회신] ${doc?.offer.title ?? title}`)}`, "메일로 회신하기")}`;
  } else if (input.kind === "request") {
    // 자료 요청: 받을 자료 체크리스트 + 회신 기한·보내는 방법 + 회신 버튼
    const { dateLabel } = await import("../config");
    const r = input.request;
    title = "자료를 요청드립니다";
    sub = `${m.name} 멘토 · 온에어플래닛`;
    word = "REQUEST";
    const reply = `mailto:${m.email}?subject=${encodeURIComponent(`[자료 제출] ${r.items.slice(0, 2).join(", ")}${r.items.length > 2 ? ` 외 ${r.items.length - 2}건` : ""}`)}`;
    body = `${lead}
      ${sectionLabel("요청 자료")}
      ${r.items.length ? listCards(r.items.map((it, i) => `${chip(String(i + 1).padStart(2, "0"), "ink")}&nbsp; <b>${esc(it)}</b>`)) : `<p style="margin:0;${TYPE.small};color:${C.muted}">요청할 자료를 적어 주세요.</p>`}
      ${sectionLabel("보내는 방법")}
      ${infoCard([
        ["회신 기한", r.due ? `<b>${esc(dateLabel(r.due))}</b>까지` : "준비되는 대로"],
        ["보내실 곳", `이 메일에 회신 · ${link(`mailto:${m.email}`, m.email)}`],
        ["보내는 법", "회신 메일에 파일을 첨부해 주세요"],
      ])}
      ${button(reply, "회신 메일 쓰기")}
      ${hint("파일이 커서 첨부가 어려우면 구글 드라이브·네이버 MYBOX 같은 공유 링크를 메일에 붙여 주셔도 됩니다. 받은 자료는 멘토링 준비에만 쓰고 외부에 공유하지 않습니다.")}`;
  } else if (input.kind === "docs") {
    // 자료 요청에 답하는 메일: 첨부한 서류 목록 + 멘토 프로필 카드와 링크
    const { fileSize } = await import("../documents");
    const { dateLabel } = await import("../config");
    const list = files ?? [];
    const profileUrl = `${links.site}/mentoring/mentors/${m.slug}`;
    title = "요청하신 자료를 보내 드립니다";
    sub = `${m.name} 멘토 · 온에어플래닛`;
    word = "DOCUMENTS";
    // 서류 카드: 왼쪽 이름·크기, 오른쪽 다운로드 버튼 (첨부는 메일 프로그램이 디자인 밖에 따로 보여 준다)
    const fileCard = (f: (typeof list)[number]) =>
      card(
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td style="vertical-align:middle;${TYPE.body};color:${C.ink};word-break:break-all"><b>${esc(f.name)}</b><br/><span style="${TYPE.small};color:${C.muted}">${fileSize(f.size)}</span></td>
          ${f.url ? `<td width="1" style="vertical-align:middle;padding-left:${SPACE.m}px;white-space:nowrap">${smallButton(f.url, "다운로드")}</td>` : ""}
        </tr></table>`,
        { gap: 0, tone: "white" }
      );
    const linked = list.some((f) => f.url);
    body = `${lead}
      ${sectionLabel("보내는 서류")}
      ${list.length ? list.map((f, i) => `<div style="margin-top:${i ? SPACE.s : 0}px">${fileCard(f)}</div>`).join("") : `<p style="margin:0;${TYPE.small};color:${C.muted}">첨부할 서류를 골라 주세요.</p>`}
      ${hint(linked
        ? `다운로드 버튼을 누르면 바로 내려받습니다${until ? ` (${esc(dateLabel(until))}까지)` : ""}. 같은 서류가 이 메일에 첨부로도 붙어 있어, 기한이 지나도 메일 아래쪽 첨부에서 받으실 수 있습니다.`
        : "서류는 이 메일에 첨부되어 있습니다. 메일 아래쪽(또는 첨부 아이콘)에서 열거나 내려받을 수 있습니다.")}
      ${sectionLabel("멘토 프로필")}
      ${card(
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td width="84" style="vertical-align:top"><img src="${links.site}${m.photo}" width="72" height="96" alt="${esc(m.name)} 멘토" style="display:block;width:72px;height:96px;border-radius:10px;object-fit:cover;border:0" /></td>
          <td style="vertical-align:top;${TYPE.small};color:${C.text}"><span style="${TYPE.heading};color:${C.ink}">${esc(m.name)} 멘토</span><br/>${esc(m.title)}<br/><span style="color:${C.muted}">${esc(m.summary)}</span></td>
        </tr></table>`,
        { tone: "white" }
      )}
      ${buttonPair([profileUrl, "멘토 프로필 보기"], [`mailto:${m.email}?subject=${encodeURIComponent("[회신] 자료 관련 문의")}`, "메일로 회신하기"])}`;
  } else {
    const q = input.qr;
    title = q.label || "안내 링크";
    sub = `${m.name} 멘토 · 온에어플래닛`;
    word = "NOTICE";
    if (qrPng) attachments.push({ filename: "QR.png", content: qrPng, cid: "campaign-qr" });
    body = `${lead}
      ${button(q.url, `${q.label || "링크"} 열기`)}
      ${qrBlock(qrPng ? "cid:campaign-qr" : "", { title: `${q.label || "링크"} 바로가기`, href: q.url })}`;
  }

  const subject = brandSubject(input.subject.trim() || CAMPAIGN_LABEL[input.kind], input.promo);
  return { subject, html: wrap(to, body, { type: "news", word, title, sub, preheader: input.message.split("\n").find((l) => l.trim())?.trim() || sub, unsubscribe: input.promo ? links.unsubscribe : undefined }), attachments };
}
