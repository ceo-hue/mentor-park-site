"use client";

import { useEffect, useState } from "react";

/** 관리 화면 로그인 여부. 페이지를 옮길 때마다 다시 묻는다 (로그인·로그아웃 직후 바로 바뀌도록) */
export function useSignedIn(path: string) {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/mentoring/session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { signedIn: false }))
      .then((d: { signedIn?: boolean }) => live && setSignedIn(Boolean(d.signedIn)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [path]);
  return signedIn;
}
