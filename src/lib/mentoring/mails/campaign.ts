import type { MailAttachment } from "./send";
import { button, chip, esc, mentorOf, noteBox, sectionLabel, wrap } from "./layout";
import { paragraphs } from "./compose";

/** 고객 메일 (웹진 · 프로필 · 제안서 · 링크·QR) */


/** 제안서 메일에 붙는 문서 (요약 + 링크) */
export type CampaignOffer = { offer: import("../offer").Offer; url: string; profiles: { slug: string; name: string }[] };

/** 고객 메일 한 통을 만든다. 디자인(머리 띠·매칭 멘토·회사 푸터)은 다른 메일과 같다 */
export async function buildCampaign(
  input: import("../campaign").CampaignInput,
  to: { mentor: string; call: string },
  links: { unsubscribe?: string; site: string },
  qrPng?: Buffer,
  doc?: CampaignOffer
): Promise<{ subject: string; html: string; attachments: MailAttachment[] }> {
  const { CAMPAIGN_LABEL } = await import("../campaign");
  const m = mentorOf(to);
  const attachments: MailAttachment[] = [];
  const lead = `<p style="margin:0;font-size:17px;font-weight:800">${esc(to.call)}, 안녕하세요.</p>${paragraphs(input.message)}`;
  let body = "";
  let title = "";
  let sub = "";

  if (input.kind === "webzine") {
    const w = input.webzine;
    title = w.title || "온에어플래닛 웹진";
    sub = `${m.name} 멘토가 전하는 극·초기 스타트업 소식`;
    const articles = w.articles
      .filter((a) => a.title.trim() || a.body.trim())
      .map(
        (a, i) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;border:1px solid #e3e9f6;border-radius:16px;background:#f8faff"><tr><td style="padding:16px 18px">
          <p style="margin:0;font-size:12px;font-weight:800;color:#215a98">${String(i + 1).padStart(2, "0")}</p>
          ${a.title ? `<p style="margin:4px 0 0;font-size:17px;font-weight:900;color:#0a0f1c">${esc(a.title)}</p>` : ""}
          ${paragraphs(a.body)}
          ${a.link ? `<p style="margin:12px 0 0"><a href="${esc(a.link)}" style="font-size:14px;font-weight:800;color:#215a98;text-decoration:none">자세히 보기 &rarr;</a></p>` : ""}
        </td></tr></table>`
      )
      .join("");
    body = `${lead}${paragraphs(w.intro)}${sectionLabel("이번 호")}${articles}`;
  } else if (input.kind === "profile") {
    const { career } = await import("@/content/mentor-profile");
    const { specialties } = await import("@/content/site");
    title = `${m.name} 멘토를 소개합니다`;
    sub = m.title;
    const spec = specialties
      .map((s) => `<tr><td style="padding:0 0 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:12px;background:#f8faff"><tr><td style="padding:10px 14px"><b style="color:#0a0f1c">${esc(s.title)}</b><br/><span style="font-size:13px;color:#56607a">${esc(s.outcome)}</span></td></tr></table></td></tr>`)
      .join("");
    const careerRows = career
      .slice(0, 4)
      .map((c) => `<tr><td style="padding:6px 0;width:150px;font-size:12px;color:#8a93a8;vertical-align:top">${esc(c.period)}</td><td style="padding:6px 0;font-size:14px"><b>${esc(c.org)}</b> <span style="color:#56607a">· ${esc(c.duty)} · ${esc(c.pos)}</span></td></tr>`)
      .join("");
    body = `${lead}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px"><tr>
        <td width="128" style="vertical-align:top"><img src="${links.site}/mentoring/photo.jpg" width="112" height="148" alt="${esc(m.name)} 멘토" style="display:block;width:112px;height:148px;border-radius:16px;object-fit:cover;border:0" /></td>
        <td style="vertical-align:top;font-size:14px;line-height:1.7;color:#33405a"><b style="font-size:20px;color:#0a0f1c">${esc(m.name)}</b><br/>${esc(m.title)}<br/>${esc(m.summary)}</td>
      </tr></table>
      ${sectionLabel("전문 분야")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${spec}</table>
      ${sectionLabel("주요 경력")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${careerRows}</table>
      ${button(`${links.site}/mentoring/mentors/${m.slug}`, "프로필 전체 보기")}`;
  } else if (input.kind === "proposal") {
    const { dayLabel } = await import("../offer");
    const d = doc?.offer.data;
    title = d ? [d.titleLine, `${d.titleEm}${d.titleTail}`].filter((x) => x.trim()).join(" ") || doc!.offer.title : "제안서";
    sub = d?.kicker ? `${d.kicker} · ${m.name} 멘토` : `${m.name} 멘토 · 온에어플래닛`;
    const row = (k: string, v: string) => `<tr><td style="padding:6px 0;width:84px;font-size:13px;color:#56607a;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;font-size:15px;font-weight:700;color:#0a0f1c">${esc(v)}</td></tr>`;
    const info = d ? d.info.filter((r) => r.label.trim() && r.value.trim()) : [];
    const plans = d ? d.plans.filter((p) => p.name.trim()) : [];
    const days = d ? d.available.map((n) => chip(dayLabel(d.year, d.month, n))).join(" ") : "";
    const tabs = ["제안 내용", ...(doc?.profiles ?? []).map((p) => `멘토 프로필 · ${p.name}`)];
    body = `${lead}${d?.lead ? paragraphs(d.lead) : ""}
      ${info.length ? `${sectionLabel("한눈에 보기")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:16px;background:#f8faff"><tr><td style="padding:10px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${info.map((r) => row(r.label, r.value)).join("")}</table></td></tr></table>` : ""}
      ${plans.length ? `${sectionLabel(d!.plansTitle || "진행 방식")}${plans.map((p, i) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:8px;border:1px solid #e3e9f6;border-radius:12px;background:#ffffff"><tr><td style="padding:10px 14px;font-size:14px">${chip(`${i + 1}안`, "ink")} <b>${esc(p.name)}</b>${p.groups ? `<span style="color:#56607a"> · ${esc(p.groups)}</span>` : ""}${p.perPerson ? `<br/><span style="font-size:12px;color:#56607a">1인당 ${esc(p.perPerson)}${p.days ? ` · ${esc(p.days)}` : ""}</span>` : ""}</td></tr></table>`).join("")}` : ""}
      ${days ? `${sectionLabel(`${d!.year}년 ${d!.month}월 멘토 가능일${d!.timeLabel ? ` · ${esc(d!.timeLabel)}` : ""}`)}<p style="margin:0;line-height:2">${days}</p>` : ""}
      ${sectionLabel("문서에 담긴 내용")}<p style="margin:0;line-height:2">${tabs.map((t) => chip(t)).join(" ")}</p>
      ${doc ? button(doc.url, "제안서 전체 보기") : ""}
      <p style="margin:6px 0 0;font-size:12px;color:#8a93a8">문서 위쪽 탭으로 제안 내용과 멘토 프로필을 오가며 볼 수 있고, 'PDF로 저장'으로 내려받을 수 있습니다.</p>
      ${d?.reply ? noteBox(d.reply, "회신 요청") : ""}
      <p style="margin:14px 0 0;font-size:14px"><a href="mailto:${esc(m.email)}?subject=${encodeURIComponent(`[회신] ${doc?.offer.title ?? title}`)}" style="font-weight:800;color:#215a98;text-decoration:none">메일로 회신하기 &rarr;</a></p>`;
  } else {
    const q = input.qr;
    title = q.label || "안내 링크";
    sub = `${m.name} 멘토 · 온에어플래닛`;
    if (qrPng) attachments.push({ filename: "QR.png", content: qrPng, cid: "campaign-qr" });
    body = `${lead}
      ${button(q.url, `${q.label || "링크"} 열기`)}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;border-radius:16px;background:#f3f6ff"><tr>
        <td width="150" style="padding:16px;vertical-align:middle">${qrPng ? `<img src="cid:campaign-qr" width="130" height="130" alt="QR" style="display:block;border-radius:10px;background:#ffffff;border:1px solid #dfe6f5" />` : ""}</td>
        <td style="padding:16px 16px 16px 0;vertical-align:middle">
          <p style="margin:0;font-size:12px;font-weight:800;color:#215a98">휴대폰으로 바로</p>
          <p style="margin:6px 0 0;font-size:14px;font-weight:700">카메라로 QR을 찍으면 바로 열립니다.</p>
          <p style="margin:4px 0 0;font-size:12px;color:#56607a;word-break:break-all">${esc(q.url)}</p>
        </td>
      </tr></table>`;
  }

  if (input.promo && links.unsubscribe) {
    body += `<p style="margin:22px 0 0;padding-top:12px;border-top:1px solid #e3e9f6;font-size:11px;line-height:1.6;color:#8a93a8">이 메일은 온에어플래닛과 함께하신 분들께 보내 드리는 광고성 정보입니다. 더 이상 받지 않으시려면 <a href="${esc(links.unsubscribe)}" style="color:#56607a">수신거부</a>를 눌러 주세요.</p>`;
  }
  const subject = `${input.promo ? "(광고) " : ""}${input.subject.trim() || `[온에어플래닛] ${CAMPAIGN_LABEL[input.kind]}`}`;
  return { subject, html: wrap(to, body, { title, sub }), attachments };
}
