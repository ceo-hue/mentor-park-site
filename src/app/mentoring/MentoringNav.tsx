"use client";

import SupportReturn from "@/app/support/SupportReturn";
import PrimaryNav from "@/app/support/PrimaryNav";

/**
 * 멘토링·관리·PMF 화면의 머리 메뉴: 모든 화면과 같은 ON AIR · MY.
 * 멘토 관리·사이트 관리로 가는 길과 로그아웃은 MY 메뉴 안에 있다.
 * 지원사업 화면에서 왔으면 '← 지원사업'을 앞에 둔다.
 */
export function MentoringNav() {
  return (
    <>
      <SupportReturn className="hidden whitespace-nowrap text-planet-ink hover:underline sm:inline">{null}</SupportReturn>
      <PrimaryNav />
    </>
  );
}
