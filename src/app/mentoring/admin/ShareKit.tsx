"use client";

import { Orb } from "@/components/ui/Orb";
import { useEffect, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";

type Props = {
  /** 시트 주소 (예: /mentoring/mentors/park-yonggeun?sheet=p-abc) */
  path: string;
  /** 시트 이름 (예: IR DECK 멘토링) */
  title: string;
  mentorName: string;
  /** 멘토링면 팀당 회차 */
  sessions?: number;
  /** 파일 이름에 쓸 짧은 이름 */
  fileName: string;
};

const QR_ERROR = "QR을 만들지 못했습니다. 다시 눌러 주세요.";
async function makeKit(path: string) {
  const url = new URL(path, window.location.origin).toString();
  const qr = await QRCode.toDataURL(url, { width: 720, margin: 2, errorCorrectionLevel: "M", color: { dark: "#0a0f1c", light: "#ffffff" } });
  return { url, qr };
}

/** 스마트폰 공유 창(카카오톡·문자 등)을 쓸 수 있는지. 서버에서는 false */
const useCanShare = () => useSyncExternalStore(() => () => {}, () => typeof navigator.share === "function", () => false);

/** QR 이미지(data: 주소)를 공유할 파일로 */
async function qrFile(dataUrl: string, name: string) {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], name, { type: "image/png" });
}

/** 멘토 관리: 시트 링크·QR·안내 문구를 만들어 메일에 붙여 쓰게 한다 */
export function ShareKit({ path, title, mentorName, sessions, fileName, embedded = false }: Props & { embedded?: boolean }) {
  const [kit, setKit] = useState<{ url: string; qr: string } | null>(null);
  const [copied, setCopied] = useState<"" | "link" | "text">("");
  const [error, setError] = useState("");
  const canShare = useCanShare();

  async function generate() {
    setError("");
    try {
      setKit(await makeKit(path));
    } catch {
      setError(QR_ERROR);
    }
  }

  // 멘토링 안에 붙어 있으면 열자마자 만든다
  useEffect(() => {
    if (!embedded) return;
    let live = true;
    makeKit(path).then((made) => live && setKit(made), () => live && setError(QR_ERROR));
    return () => { live = false; };
  }, [embedded, path]);

  const invite = kit
    ? [
        `[온에어플래닛 멘토링] ${title} 일정 안내`,
        "",
        `안녕하세요, ${mentorName} 멘토입니다.`,
        "아래 링크(또는 첨부한 QR)로 접속해 가능한 시간에 멘토링을 신청해 주세요.",
        "",
        sessions ? `- 진행: 팀당 ${sessions}회차, 1회 1시간` : "- 진행: 1회 1시간",
        `- 신청 링크: ${kit.url}`,
        "- 비밀번호: [여기에 시트 비밀번호를 적어 주세요]",
        "",
        "신청하신 시간을 멘토가 확정하면 메일로 알려 드립니다. 맞는 시간이 없으면 신청 페이지의 '다른 시간 제안하기'로 원하는 시간을 보내 주세요.",
      ].join("\n")
    : "";

  /** 스마트폰 공유 창: 안내 문구 + 링크, 되면 QR 이미지도 함께 */
  async function share() {
    if (!kit) return;
    setError("");
    // 링크는 url로 따로 붙고, 비밀번호 자리(직접 채우는 칸)는 공유 문구에서 뺀다 (비밀번호는 따로 알려 주세요)
    const text = invite.split("\n").filter((line) => !line.startsWith("- 신청 링크:") && !line.startsWith("- 비밀번호:")).join("\n");
    try {
      const file = await qrFile(kit.qr, `onairplanet-${fileName}-qr.png`).catch(() => null);
      const withFile = file && navigator.canShare?.({ files: [file] }) ? { files: [file] } : {};
      await navigator.share({ title: `${title} 신청 안내`, text, url: kit.url, ...withFile });
    } catch (e) {
      // 사용자가 공유 창을 닫은 것은 오류가 아니다
      if ((e as Error).name !== "AbortError") setError("공유하지 못했습니다. '링크 복사'를 써 주세요.");
    }
  }

  async function copy(text: string, what: "link" | "text") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      setError("복사하지 못했습니다. 직접 선택해서 복사해 주세요.");
    }
  }

  if (!kit && embedded) return <p className="text-xs text-mute">{error || "링크와 QR을 만드는 중입니다…"}</p>;
  if (!kit) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={generate} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 text-xs font-bold hover:border-planet-ink hover:text-planet-ink">
          <span aria-hidden="true">▦</span> 링크·QR 만들기
        </button>
        <span className="text-xs text-mute">멘티에게 보낼 메일에 넣을 링크, QR, 안내 문구를 만듭니다.</span>
        {error && <span role="alert" className="text-xs font-semibold text-[#b33d3d]">{error}</span>}
      </div>
    );
  }

  return (
    <div className={`grid gap-4 @min-[30rem]:grid-cols-[10rem_minmax(0,1fr)] ${embedded ? "" : "rounded-2xl border border-ink/10 bg-white p-4"}`}>
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={kit.qr} alt={`${title} 신청 페이지 QR 코드`} width={160} height={160} className="mx-auto size-40 rounded-xl border border-ink/10" />
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">
          {canShare && (
            <button type="button" onClick={share} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-planet-ink px-4 text-xs font-bold text-white hover:brightness-110">
              공유하기<Orb small />
            </button>
          )}
          <a href={kit.qr} download={`onairplanet-${fileName}-qr.png`} className={canShare ? "inline-flex min-h-9 items-center rounded-full border border-planet-ink/40 bg-white px-4 text-xs font-bold text-planet-ink hover:border-planet-ink" : "inline-flex min-h-9 items-center rounded-full bg-planet-ink px-4 text-xs font-bold text-white hover:brightness-110"}>
            QR 이미지 저장
          </a>
        </div>
      </div>
      <div className="min-w-0 space-y-3">
        <div>
          <p className="text-xs font-bold text-mute">신청 링크</p>
          <div className="mt-1 flex gap-2">
            <input readOnly value={kit.url} onFocus={(e) => e.currentTarget.select()} aria-label="신청 링크" className="min-w-0 flex-1 rounded-xl border border-ink/15 bg-sky-0 px-3 py-2 font-mono text-xs" />
            <button type="button" onClick={() => copy(kit.url, "link")} className="shrink-0 rounded-full border border-ink/15 bg-white px-4 text-xs font-bold hover:border-planet-ink">
              {copied === "link" ? "복사됨 ✓" : "링크 복사"}
            </button>
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-mute">메일 안내 문구 (비밀번호 자리는 직접 채워 주세요)</p>
            <button type="button" onClick={() => copy(invite, "text")} className="shrink-0 rounded-full bg-planet-ink px-4 py-1.5 text-xs font-bold text-white hover:brightness-110">
              {copied === "text" ? "복사됨 ✓" : "문구 복사"}
            </button>
          </div>
          <textarea readOnly value={invite} rows={9} aria-label="메일 안내 문구" className="mt-1 w-full rounded-xl border border-ink/15 bg-sky-0 px-3 py-2 text-xs leading-relaxed" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a href={kit.url} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-planet-ink underline underline-offset-4">
            페이지 열어 보기 ↗
          </a>
          {!embedded && (
            <button type="button" onClick={() => setKit(null)} className="text-xs font-bold text-mute hover:text-ink">
              닫기
            </button>
          )}
          {error && <span role="alert" className="text-xs font-semibold text-[#b33d3d]">{error}</span>}
        </div>
      </div>
    </div>
  );
}
