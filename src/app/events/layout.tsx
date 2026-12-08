import type { Viewport } from "next";
import { ScrollUnlock } from "../mentoring/ScrollUnlock";

/**
 * 행사 전용 화면: 온에어플래닛 머리글·바닥글 없이 행사 포스터의 남색·하늘색으로만 보인다.
 * 참가자가 행사 안내에만 집중하도록 한다.
 */
export const viewport: Viewport = { themeColor: "#16134d" };

export default function EventLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-svh bg-[#16134d] text-white">
      <ScrollUnlock />
      {children}
    </div>
  );
}
