"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";

/**
 * 관리 화면 위 '내 명함': 누르면 디지털 명함 QR이 크게 뜬다.
 * 만난 자리에서 상대가 카메라로 찍으면 명함이 열리고, 카카오톡·문자로 보낼 때는 '공유하기'.
 */

const useCanShare = () => useSyncExternalStore(() => () => {}, () => typeof navigator.share === "function", () => false);

const primary = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-planet-ink px-5 text-sm font-bold text-white hover:brightness-110";
const outline = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-planet-ink/40 bg-white px-5 text-sm font-bold text-planet-ink hover:border-planet-ink";

export function MyCardButton({ path, name }: { path: string; name: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const canShare = useCanShare();
  const url = () => new URL(path, window.location.origin).toString();

  async function open() {
    setError("");
    dialog.current?.showModal();
    if (!qr) {
      try {
        setQr(await QRCode.toDataURL(url(), { width: 640, margin: 2, errorCorrectionLevel: "M", color: { dark: "#0a0f1c", light: "#ffffff" } }));
      } catch {
        setError("QR을 만들지 못했습니다. 다시 열어 주세요.");
      }
    }
  }

  async function share() {
    setError("");
    try {
      await navigator.share({ title: `${name} 명함`, text: `안녕하세요, ${name}입니다. 제 명함을 보내 드립니다.`, url: url() });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError("공유하지 못했습니다. '링크 복사'를 써 주세요.");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("복사하지 못했습니다.");
    }
  }

  return (
    <>
      <button type="button" onClick={open} className="holo holo-dots inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 text-[15px] font-black text-planet-ink shadow-[0_10px_22px_-14px_rgba(33,90,152,0.7)] ring-1 ring-ink/10 hover:ring-planet-ink/40">
        <span aria-hidden="true">🪪</span> 내 명함 QR
      </button>
      <dialog ref={dialog} aria-label="내 디지털 명함" className="m-auto w-[min(26rem,calc(100%-1.5rem))] max-w-none rounded-3xl border border-ink/10 bg-white p-0 text-ink shadow-xl backdrop:bg-ink/55">
        <div className="p-5 text-center sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black">내 디지털 명함</h2>
            <button type="button" onClick={() => dialog.current?.close()} aria-label="닫기" className="grid size-9 place-items-center rounded-full text-xl text-mute hover:bg-sky-0 hover:text-ink">×</button>
          </div>
          <p className="mt-1 text-sm text-mute">상대방이 휴대폰 카메라로 찍으면 명함이 열립니다. 연락처 저장과 명함 교환을 할 수 있습니다.</p>
          <div className="mx-auto mt-4 grid size-64 place-items-center rounded-2xl border border-ink/10 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qr ? <img src={qr} alt={`${name} 명함 QR 코드`} width={256} height={256} className="size-64 rounded-2xl" /> : <span className="text-sm text-mute">QR을 만드는 중…</span>}
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {canShare && <button type="button" onClick={share} className={primary}><span aria-hidden="true">↗</span> 공유하기</button>}
            <button type="button" onClick={copy} className={canShare ? outline : primary}>{copied ? "복사됨 ✓" : "링크 복사"}</button>
            <a href={path} target="_blank" rel="noopener noreferrer" className={outline}>명함 보기 ↗</a>
          </div>
          {error && <p role="alert" className="mt-3 text-sm font-semibold text-[#b33d3d]">{error}</p>}
        </div>
      </dialog>
    </>
  );
}
