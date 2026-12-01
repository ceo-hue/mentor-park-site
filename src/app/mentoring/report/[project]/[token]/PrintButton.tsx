"use client";

/** 보고서를 인쇄하거나 PDF로 저장 */
export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-full bg-white/85 px-4 py-2 text-xs font-black text-ink shadow-sm backdrop-blur hover:bg-white">
      인쇄 · PDF 저장
    </button>
  );
}
