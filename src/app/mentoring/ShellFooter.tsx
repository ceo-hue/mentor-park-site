"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** 일하는 화면(멘토 관리 · 사이트 관리)은 조용한 한 줄, 방문자 화면은 행성 지평선 푸터. */
export function ShellFooter({ work, children }: { work: ReactNode; children: ReactNode }) {
  return /^\/mentoring\/(admin|site)(\/|$)/.test(usePathname()) ? work : children;
}
