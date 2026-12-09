"use client";

import { useState } from "react";

/** 누르면 글자를 복사하고 잠깐 "복사됨"으로 바뀐다 */
export function CopyButton({ text, label = "주소 복사", className = "" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch {
          /* 복사가 막힌 브라우저: 화면의 주소를 길게 눌러 복사 */
        }
      }}
      className={className}
    >
      <span aria-live="polite">{done ? "복사됨 ✓" : label}</span>
    </button>
  );
}
