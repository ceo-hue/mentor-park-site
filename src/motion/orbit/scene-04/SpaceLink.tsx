"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CSSProperties, MouseEvent, ReactNode } from "react";
import { loginHref, memberReady, useMember } from "@/components/member/useMember";
import { spaceOf, type World } from "@/app/support/worlds";

/**
 * 홈 여정에서 3D 공간으로 들어가는 링크. 3D는 개인 공간이라
 * 로그인하지 않았으면 로그인 화면을 먼저 띄운다.
 */
export function SpaceLink({ world, className, style, label, children }: {
  world: World; className?: string; style?: CSSProperties; label?: string; children: ReactNode;
}) {
  const member = useMember();
  const router = useRouter();
  const space = spaceOf(world);
  function open(e: MouseEvent<HTMLAnchorElement>) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    memberReady().then(m => router.push(m ? space : loginHref));
  }
  return <Link href={member ? space : loginHref} prefetch={false} className={className} style={style} aria-label={label} onClick={open}>{children}</Link>;
}
