import { ImageResponse } from "next/og";
import { eventName } from "@/content/events";
import { findEventIn } from "@/lib/site/custom-events";
import { eventHidden } from "@/lib/site/overrides";
import { siteSettings } from "@/lib/site/settings";
import { eventWhen } from "../../../mentoring/events/format";

const SIZE = { width: 1200, height: 630 };

/**
 * 카톡 · 문자로 공유할 때 보이는 행사 그림 (포스터를 올리지 않은 행사).
 * 그림이 없으면 카톡이 화면의 첫 사진(멘토 얼굴)을 가져가 버려서, 제목이 크게 보이는 그림을 만든다.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const settings = await siteSettings();
  const e = findEventIn((await params).slug, settings);
  if (!e || eventHidden(e.slug, settings)) return new Response("Not found", { status: 404 });

  const name = eventName(e);
  const subtitle = e.subtitle;
  const when = eventWhen(e);
  const where = e.venue?.name ?? (e.online ? "비대면 온라인" : "");
  const hosts = e.hosts.join(" × ");
  const crew = e.mentors.length;
  const chips = [crew > 0 && `멘토 ${crew}명`, e.tickets && `티켓 ${e.tickets.total}장`, e.tickets && "멘토 요청 받는 중"].filter((x): x is string => Boolean(x));

  // 쌍점(:)만 하늘색으로 (행사 페이지 제목과 같게)
  const [before, after] = name.includes(":") ? [name.slice(0, name.indexOf(":")), name.slice(name.indexOf(":") + 1)] : [name, ""];
  const text = [name, subtitle, when, where, hosts, ...chips, "onairplanet.com"].join("");
  const fonts = await koreanFonts(text);
  if (!fonts) return Response.redirect(new URL("/opengraph-image.png", _request.url), 302);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", color: "white", fontFamily: "NotoKR", background: "radial-gradient(ellipse at 50% -10%, #2f2f9e 0%, #1b1863 45%, #16134d 80%)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 28, fontWeight: 700, color: "rgba(255,255,255,0.72)" }}>
          <span>{hosts}</span>
          <span style={{ display: "flex", padding: "8px 22px", borderRadius: 999, background: "#3fc8f4", color: "#16134d", fontWeight: 900 }}>{e.online ? "ONLINE" : "EVENT"}</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", flexWrap: "wrap", fontSize: name.length > 16 ? 92 : 112, fontWeight: 900, lineHeight: 1.05, letterSpacing: -3 }}>
            <span>{before}</span>
            {after && <span style={{ color: "#3fc8f4" }}>:</span>}
            {after && <span>{after}</span>}
          </div>
          {subtitle && <div style={{ display: "flex", marginTop: 18, fontSize: 60, fontWeight: 900, color: "#3fc8f4", letterSpacing: -1.5 }}>{subtitle}</div>}
          <div style={{ display: "flex", marginTop: 26, fontSize: 34, fontWeight: 700, color: "rgba(255,255,255,0.85)" }}>{[when, where].filter(Boolean).join("  ·  ")}</div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", gap: 12 }}>
            {chips.map((c) => (
              <span key={c} style={{ display: "flex", padding: "10px 22px", borderRadius: 999, fontSize: 26, fontWeight: 700, background: "rgba(255,255,255,0.1)", border: "2px solid rgba(255,255,255,0.18)" }}>
                {c}
              </span>
            ))}
          </div>
          <span style={{ fontSize: 26, fontWeight: 700, color: "rgba(255,255,255,0.6)" }}>onairplanet.com</span>
        </div>
      </div>
    ),
    {
      ...SIZE,
      fonts,
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    },
  );
}

/** 그림에 쓰는 글자만 담은 한글 글꼴 (Noto Sans KR, 굵게 · 아주 굵게). 못 받으면 null */
async function koreanFonts(text: string) {
  try {
    const chars = [...new Set(text)].join("");
    const css = await fetch(`https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@700;900&text=${encodeURIComponent(chars)}`, { cache: "force-cache" }).then((r) => (r.ok ? r.text() : ""));
    const faces = [...css.matchAll(/font-weight:\s*(\d+);[\s\S]*?src:\s*url\(([^)]+)\)\s*format\('(?:truetype|opentype)'\)/g)];
    if (faces.length === 0) return null;
    return await Promise.all(
      faces.map(async ([, weight, url]) => ({
        name: "NotoKR",
        data: await fetch(url, { cache: "force-cache" }).then((r) => r.arrayBuffer()),
        weight: Number(weight) as 700 | 900,
        style: "normal" as const,
      })),
    );
  } catch {
    return null;
  }
}
