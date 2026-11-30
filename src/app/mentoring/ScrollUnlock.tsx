"use client";

import { useEffect } from "react";

/** 홈의 인트로용 스크롤 잠금(is-gated)을 멘토링 페이지에서는 푼다 */
export function ScrollUnlock() {
  useEffect(() => {
    document.documentElement.classList.remove("is-gated");
  }, []);
  return null;
}
